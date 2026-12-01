"""Message lifecycle: create, receipts (delivered/read), reactions, deletion,
and disappearing-message expiry.

Status model
------------
When a message is stored we create one `message_receipts` row per recipient.
The sender-facing status is derived, never stored:

    sending    client-only, before the POST returns
    sent       stored on the server (receipt rows exist)
    delivered  every recipient's client acknowledged it over the socket
    read       every recipient opened the conversation past it

Functions here return the realtime events to emit as `(user_ids, event)`
tuples; routers hand them to the connection manager after the DB commit, so
clients never hear about data that was rolled back.
"""
from collections import defaultdict
from datetime import timedelta

from fastapi import HTTPException, status
from sqlalchemy import and_, delete, func, or_, select, update
from sqlalchemy.orm import Session, aliased, selectinload

from ..config import MAX_MESSAGE_LENGTH
from ..models import (
    Attachment,
    Block,
    HiddenMessage,
    Conversation,
    ConversationMember,
    Message,
    MessageReceipt,
    Reaction,
    User,
    utcnow,
)
from ..schemas import SendMessage
from .serializers import message_out

Event = tuple[list[int], dict]

MESSAGE_LOAD_OPTIONS = (
    selectinload(Message.reactions),
    selectinload(Message.attachments),
    selectinload(Message.reply_to).selectinload(Message.attachments),
)


def not_expired():
    return or_(Message.expires_at.is_(None), Message.expires_at > utcnow())


def not_hidden(user_id: int):
    """Exclude messages this user deleted "for me", and everything up to the
    point where they deleted the whole chat (ConversationMember.cleared_message_id)."""
    cm = aliased(ConversationMember)
    cleared = (
        select(func.coalesce(func.max(cm.cleared_message_id), 0))
        .where(cm.user_id == user_id, cm.conversation_id == Message.conversation_id)
        .correlate(Message)
        .scalar_subquery()
    )
    return and_(
        Message.id.not_in(select(HiddenMessage.message_id).where(HiddenMessage.user_id == user_id)),
        Message.id > cleared,
    )


EDIT_WINDOW = timedelta(hours=24)  # Signal allows edits for 24 hours
MAX_PINS = 3  # Signal keeps up to three pinned messages per chat


def member_ids(db: Session, conversation_id: int) -> list[int]:
    return list(
        db.scalars(
            select(ConversationMember.user_id).where(
                ConversationMember.conversation_id == conversation_id
            )
        )
    )


def load_message(db: Session, message_id: int) -> Message | None:
    return db.scalar(select(Message).where(Message.id == message_id).options(*MESSAGE_LOAD_OPTIONS))


# ---------------------------------------------------------------- statuses
def compute_statuses(db: Session, message_ids: list[int], viewer: User) -> dict[int, str]:
    """Derive sent/delivered/read for messages from their receipt rows."""
    if not message_ids:
        return {}
    rows = db.execute(
        select(
            MessageReceipt.message_id,
            func.count(),
            func.count(MessageReceipt.delivered_at),
            func.count(MessageReceipt.read_at),
        )
        .where(MessageReceipt.message_id.in_(message_ids))
        .group_by(MessageReceipt.message_id)
    ).all()
    # No recipients (Note to Self, or a group you're alone in): there is no
    # one left to deliver to, so Signal shows these as read straight away.
    result: dict[int, str] = {mid: "read" for mid in message_ids}
    # ...unless someone else is in the chat but has no receipt: they blocked
    # the sender, so the message stays at "sent" forever (as in Signal).
    missing = set(message_ids) - {r[0] for r in rows}
    if missing:
        others = (
            select(func.count(ConversationMember.id))
            .where(ConversationMember.conversation_id == Message.conversation_id)
            .correlate(Message)
            .scalar_subquery()
        )
        for mid in db.scalars(select(Message.id).where(Message.id.in_(missing), others > 1)):
            result[mid] = "sent"
    for mid, total, delivered, read in rows:
        if read == total and viewer.read_receipts_enabled:
            result[mid] = "read"
        elif delivered == total:
            result[mid] = "delivered"
        else:
            result[mid] = "sent"
    return result


def _status_events(db: Session, message_ids: set[int]) -> list[Event]:
    """Recompute statuses for the given messages and notify each sender."""
    if not message_ids:
        return []
    rows = db.execute(
        select(Message.id, Message.sender_id, Message.conversation_id).where(
            Message.id.in_(message_ids), Message.kind == "text"
        )
    ).all()
    by_sender: dict[int, list[tuple[int, int]]] = defaultdict(list)
    for mid, sender_id, conv_id in rows:
        if sender_id is not None:
            by_sender[sender_id].append((mid, conv_id))

    events: list[Event] = []
    for sender_id, items in by_sender.items():
        sender = db.get(User, sender_id)
        if sender is None:
            continue
        statuses = compute_statuses(db, [mid for mid, _ in items], sender)
        by_conv: dict[int, list[dict]] = defaultdict(list)
        for mid, conv_id in items:
            by_conv[conv_id].append({"id": mid, "status": statuses[mid]})
        for conv_id, updates in by_conv.items():
            events.append(
                ([sender_id], {"type": "message.status", "conversation_id": conv_id, "updates": updates})
            )
    return events


# ---------------------------------------------------------------- create
def create_message(
    db: Session, conv: Conversation, sender: User, data: SendMessage, *, forwarded: bool = False
) -> tuple[Message, list[Event]]:
    # Idempotent retries: same (sender, client_id) returns the stored message.
    if data.client_id:
        existing = db.scalar(
            select(Message)
            .where(Message.sender_id == sender.id, Message.client_id == data.client_id)
            .options(*MESSAGE_LOAD_OPTIONS)
        )
        if existing:
            return existing, []

    body = data.body.strip()
    if len(body) > MAX_MESSAGE_LENGTH:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Message is too long")

    attachments: list[Attachment] = []
    if data.attachment_ids:
        attachments = list(
            db.scalars(
                select(Attachment).where(
                    Attachment.id.in_(data.attachment_ids),
                    Attachment.uploader_id == sender.id,
                    Attachment.message_id.is_(None),
                )
            )
        )
        if len(attachments) != len(set(data.attachment_ids)):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid attachment")
    if not body and not attachments:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Message is empty")

    if data.reply_to_id is not None:
        target = db.get(Message, data.reply_to_id)
        if target is None or target.conversation_id != conv.id or target.kind != "text":
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Cannot reply to that message")

    now = utcnow()
    msg = Message(
        conversation_id=conv.id,
        sender_id=sender.id,
        client_id=data.client_id,
        kind="text",
        body=body,
        reply_to_id=data.reply_to_id,
        is_forwarded=forwarded,
        created_at=now,
        expires_at=now + timedelta(seconds=conv.disappearing_seconds)
        if conv.disappearing_seconds
        else None,
    )
    db.add(msg)
    db.flush()  # assigns msg.id

    for att in attachments:
        att.message_id = msg.id

    recipients = [uid for uid in member_ids(db, conv.id) if uid != sender.id]
    if conv.type == "direct" and recipients:
        peer_id = recipients[0]
        if db.get(Block, (sender.id, peer_id)):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Unblock this person to send them a message")
        if db.get(Block, (peer_id, sender.id)):
            # Like Signal: the sender isn't told. The message is stored but
            # hidden from the blocker and never delivered (stays "sent").
            db.add(HiddenMessage(user_id=peer_id, message_id=msg.id))
            recipients = []
    db.add_all(MessageReceipt(message_id=msg.id, user_id=uid) for uid in recipients)

    conv.last_activity_at = now
    # The sender has obviously read everything up to their own message.
    db.execute(
        update(ConversationMember)
        .where(ConversationMember.conversation_id == conv.id, ConversationMember.user_id == sender.id)
        .values(last_read_message_id=msg.id)
    )
    # A new message un-archives the chat, like Signal — except muted chats
    # of people who turned on "Keep muted chats archived".
    keeps_archived = select(User.id).where(User.keep_muted_archived.is_(True))
    db.execute(
        update(ConversationMember)
        .where(
            ConversationMember.conversation_id == conv.id,
            or_(ConversationMember.is_muted.is_(False), ConversationMember.user_id.not_in(keeps_archived)),
        )
        .values(is_archived=False)
    )
    db.commit()

    msg = load_message(db, msg.id)
    assert msg is not None
    events: list[Event] = [
        ([sender.id], {"type": "message.new", "message": message_out(msg, sender.id, "sent").model_dump(mode="json")}),
    ]
    if recipients:
        events.append(
            (recipients, {"type": "message.new", "message": message_out(msg, -1).model_dump(mode="json")})
        )
    return msg, events


def create_system_message(
    db: Session, conv: Conversation, actor_id: int, event: str, **extra
) -> Message:
    """Group timeline events ("Priya added Rohan"). Stored structurally so
    each client can phrase it from its own point of view. Caller commits."""
    now = utcnow()
    msg = Message(
        conversation_id=conv.id,
        sender_id=None,
        kind="system",
        body="",
        meta={"event": event, "actor_id": actor_id, **extra},
        created_at=now,
    )
    db.add(msg)
    conv.last_activity_at = now
    db.flush()
    return msg


# ---------------------------------------------------------------- receipts
def mark_delivered(db: Session, user: User, message_ids: list[int] | None = None) -> list[Event]:
    """Mark messages delivered to `user`. With no ids, everything pending
    (used when a client connects after being offline)."""
    conditions = [MessageReceipt.user_id == user.id, MessageReceipt.delivered_at.is_(None)]
    if message_ids is not None:
        if not message_ids:
            return []
        conditions.append(MessageReceipt.message_id.in_(message_ids))
    affected = set(db.scalars(select(MessageReceipt.message_id).where(*conditions)))
    if not affected:
        return []
    db.execute(update(MessageReceipt).where(*conditions).values(delivered_at=utcnow()))
    db.commit()
    return _status_events(db, affected)


def mark_read(db: Session, user: User, member: ConversationMember, up_to_id: int) -> list[Event]:
    """Advance the member's read pointer and fill in read receipts."""
    if member.marked_unread:  # opening the chat clears "Mark as unread"
        member.marked_unread = False
        db.commit()
    if up_to_id <= member.last_read_message_id:
        return []
    member.last_read_message_id = up_to_id
    msg_ids_subq = select(Message.id).where(
        Message.conversation_id == member.conversation_id, Message.id <= up_to_id
    )
    conditions = [
        MessageReceipt.user_id == user.id,
        MessageReceipt.message_id.in_(msg_ids_subq),
        or_(MessageReceipt.read_at.is_(None), MessageReceipt.delivered_at.is_(None)),
    ]
    affected = set(db.scalars(select(MessageReceipt.message_id).where(*conditions)))
    now = utcnow()
    if affected:
        db.execute(
            update(MessageReceipt)
            .where(*conditions)
            .values(
                delivered_at=func.coalesce(MessageReceipt.delivered_at, now),
                # Privacy: with read receipts off we track our own read
                # pointer (for unread badges) but never tell the sender.
                read_at=func.coalesce(MessageReceipt.read_at, now)
                if user.read_receipts_enabled
                else MessageReceipt.read_at,
            )
        )
    db.commit()
    events = _status_events(db, affected)
    # Sync the unread badge across the reader's other tabs/devices.
    events.append(
        ([user.id], {"type": "conversation.read", "conversation_id": member.conversation_id, "message_id": up_to_id})
    )
    return events


# ---------------------------------------------------------------- reactions / delete
def set_reaction(db: Session, msg: Message, user: User, emoji: str | None) -> list[Event]:
    existing = db.scalar(select(Reaction).where(Reaction.message_id == msg.id, Reaction.user_id == user.id))
    if emoji is None:
        if existing:
            db.delete(existing)
    elif existing:
        existing.emoji = emoji
    else:
        db.add(Reaction(message_id=msg.id, user_id=user.id, emoji=emoji))
    db.commit()
    db.refresh(msg, attribute_names=["reactions"])
    return [
        (
            member_ids(db, msg.conversation_id),
            {
                "type": "message.reactions",
                "conversation_id": msg.conversation_id,
                "message_id": msg.id,
                "reactions": [{"user_id": r.user_id, "emoji": r.emoji} for r in msg.reactions],
            },
        )
    ]


def delete_for_everyone(db: Session, msg: Message) -> list[Event]:
    """Tombstone the message (Signal shows 'This message was deleted')."""
    msg.deleted_at = utcnow()
    msg.body = ""
    db.execute(delete(Reaction).where(Reaction.message_id == msg.id))
    db.commit()
    return [
        (
            member_ids(db, msg.conversation_id),
            {"type": "message.deleted", "conversation_id": msg.conversation_id, "message_id": msg.id},
        )
    ]


def edit_message(db: Session, msg: Message, editor: User, body: str) -> list[Event]:
    """Sender-only text edit within the edit window. Everyone in the chat
    receives the new text live; the bubble then shows "Edited"."""
    if msg.sender_id != editor.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You can only edit your own messages")
    if msg.kind != "text" or msg.deleted_at is not None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This message can't be edited")
    if utcnow() - msg.created_at > EDIT_WINDOW:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Messages can only be edited for 24 hours")
    body = body.strip()
    if not body and not msg.attachments:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Message is empty")
    if body == msg.body:
        return []
    msg.body = body
    msg.edited_at = utcnow()
    db.commit()
    return [
        (
            member_ids(db, msg.conversation_id),
            {
                "type": "message.edited",
                "conversation_id": msg.conversation_id,
                "message_id": msg.id,
                "body": msg.body,
                "edited_at": msg.edited_at.isoformat() + "Z",
            },
        )
    ]


def hide_for_me(db: Session, msg: Message, user: User) -> list[Event]:
    """"Delete for me". Only this user's other tabs/devices are told."""
    exists = db.get(HiddenMessage, (user.id, msg.id))
    if exists is None:
        db.add(HiddenMessage(user_id=user.id, message_id=msg.id))
        db.commit()
    return [
        ([user.id], {"type": "message.hidden", "conversation_id": msg.conversation_id, "message_ids": [msg.id]})
    ]


# ---------------------------------------------------------------- disappearing
def purge_expired(db: Session) -> list[Event]:
    """Hard-delete messages whose disappearing timer ran out."""
    rows = db.execute(
        select(Message.id, Message.conversation_id).where(
            and_(Message.expires_at.is_not(None), Message.expires_at <= utcnow())
        )
    ).all()
    if not rows:
        return []
    by_conv: dict[int, list[int]] = defaultdict(list)
    for mid, conv_id in rows:
        by_conv[conv_id].append(mid)
    # Detach quotes pointing at the expiring messages before deleting them.
    ids = [mid for mid, _ in rows]
    db.execute(update(Message).where(Message.reply_to_id.in_(ids)).values(reply_to_id=None))
    db.execute(delete(Message).where(Message.id.in_(ids)))
    db.commit()
    return [
        (member_ids(db, conv_id), {"type": "message.expired", "conversation_id": conv_id, "message_ids": mids})
        for conv_id, mids in by_conv.items()
    ]


# ---------------------------------------------------------------- pinning
def set_pinned(db: Session, msg: Message, user: User, pinned: bool) -> list[Event]:
    """Pin or unpin a message for everyone in the chat. Pinning a fourth
    message unpins the oldest, like Signal. Pinning posts a system line."""
    if msg.kind != "text" or msg.deleted_at is not None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This message can't be pinned")
    conv = db.get(Conversation, msg.conversation_id)
    assert conv is not None
    if pinned == (msg.pinned_at is not None):
        return []
    events: list[Event] = []
    everyone = member_ids(db, conv.id)
    if pinned:
        current = list(
            db.scalars(
                select(Message)
                .where(Message.conversation_id == conv.id, Message.pinned_at.is_not(None))
                .order_by(Message.pinned_at.asc())
            )
        )
        for old in current[: max(0, len(current) - (MAX_PINS - 1))]:
            old.pinned_at = None
            old.pinned_by_id = None
        msg.pinned_at = utcnow()
        msg.pinned_by_id = user.id
        sys_msg = create_system_message(db, conv, user.id, "message_pinned", message_id=msg.id)
        db.commit()
        loaded = load_message(db, sys_msg.id)
        assert loaded is not None
        events.append((everyone, {"type": "message.new", "message": message_out(loaded, -1).model_dump(mode="json")}))
    else:
        msg.pinned_at = None
        msg.pinned_by_id = None
        db.commit()
    events.append((everyone, {"type": "conversation.changed", "conversation_id": conv.id}))
    return events
