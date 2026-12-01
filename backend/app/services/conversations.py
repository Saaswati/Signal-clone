"""Conversation queries, permission checks and the (batched) builder for
the conversation list, which is the hottest read path in the app."""
from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from ..models import Block, Contact, Conversation, ConversationMember, Message, User, utcnow
from ..schemas import ConversationOut, GroupCreate, MemberOut
from .messages import MAX_PINS, MESSAGE_LOAD_OPTIONS, compute_statuses, create_system_message, not_expired, not_hidden
from .serializers import ContactMap, load_contact_map, message_out, user_public


# ---------------------------------------------------------------- access
def get_membership(db: Session, conversation_id: int, user_id: int) -> ConversationMember:
    member = db.scalar(
        select(ConversationMember).where(
            ConversationMember.conversation_id == conversation_id,
            ConversationMember.user_id == user_id,
        )
    )
    if member is None:
        # 404 rather than 403: don't reveal that the conversation exists.
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conversation not found")
    return member


def require_group_admin(member: ConversationMember) -> None:
    if member.conversation.type != "group":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Only groups have admins")
    if member.role != "admin":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only admins can do that")


def related_user_ids(db: Session, user_id: int) -> set[int]:
    """Everyone who should hear about this user's presence/profile changes:
    people sharing a conversation, plus people who saved them as a contact."""
    my_convs = select(ConversationMember.conversation_id).where(ConversationMember.user_id == user_id)
    sharing = set(
        db.scalars(
            select(ConversationMember.user_id).where(ConversationMember.conversation_id.in_(my_convs))
        )
    )
    saved_me = set(db.scalars(select(Contact.owner_id).where(Contact.contact_id == user_id)))
    return (sharing | saved_me) - {user_id}


# ---------------------------------------------------------------- create
def direct_key(a: int, b: int) -> str:
    lo, hi = sorted((a, b))
    return f"{lo}:{hi}"


def get_or_create_direct(db: Session, me: User, other_id: int) -> tuple[Conversation, bool]:
    other = db.get(User, other_id)
    if other is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    key = direct_key(me.id, other_id)
    conv = db.scalar(select(Conversation).where(Conversation.direct_key == key))
    if conv:
        return conv, False
    conv = Conversation(type="direct", direct_key=key, created_by_id=me.id)
    conv.members.append(ConversationMember(user_id=me.id, role="member"))
    if other_id != me.id:  # Note to Self has a single member
        conv.members.append(ConversationMember(user_id=other_id, role="member"))
    db.add(conv)
    db.commit()
    return conv, True


def create_group(db: Session, me: User, data: GroupCreate) -> Conversation:
    ids = {uid for uid in data.member_ids if uid != me.id}
    found = set(db.scalars(select(User.id).where(User.id.in_(ids)))) if ids else set()
    if found != ids:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Unknown member")
    conv = Conversation(
        type="group",
        title=data.title.strip(),
        description=data.description.strip(),
        avatar_color=data.avatar_color or "A110",
        created_by_id=me.id,
    )
    conv.members.append(ConversationMember(user_id=me.id, role="admin"))
    conv.members.extend(ConversationMember(user_id=uid, role="member") for uid in sorted(ids))
    db.add(conv)
    db.flush()
    create_system_message(db, conv, me.id, "group_created", title=conv.title)
    db.commit()
    return conv


# ---------------------------------------------------------------- read models
def _title_for(conv: Conversation, viewer_id: int, contacts: ContactMap) -> tuple[str, User | None]:
    if conv.type == "group":
        return conv.title or "Group", None
    peer = next((m.user for m in conv.members if m.user_id != viewer_id), None)
    if peer is None:  # Note to Self
        return "Note to Self", None
    return contacts.get(peer.id) or peer.display_name or peer.phone, peer


def build_conversations(db: Session, viewer: User, convs: list[Conversation]) -> list[ConversationOut]:
    """Assemble ConversationOut for many conversations with a fixed number of
    queries (no N+1): members, unread counts, last messages and statuses."""
    if not convs:
        return []
    conv_ids = [c.id for c in convs]
    contacts = load_contact_map(db, viewer.id)

    # Make sure members + users are loaded in one go.
    convs = list(
        db.scalars(
            select(Conversation)
            .where(Conversation.id.in_(conv_ids))
            .options(selectinload(Conversation.members).selectinload(ConversationMember.user))
        )
    )
    my_rows = {m.conversation_id: m for c in convs for m in c.members if m.user_id == viewer.id}

    # Unread = visible text messages after my read pointer, not sent by me.
    unread = dict(
        db.execute(
            select(Message.conversation_id, func.count(Message.id))
            .join(
                ConversationMember,
                (ConversationMember.conversation_id == Message.conversation_id)
                & (ConversationMember.user_id == viewer.id),
            )
            .where(
                Message.conversation_id.in_(conv_ids),
                Message.id > ConversationMember.last_read_message_id,
                Message.kind == "text",
                Message.sender_id != viewer.id,
                Message.deleted_at.is_(None),
                not_expired(),
                not_hidden(viewer.id),
            )
            .group_by(Message.conversation_id)
        ).all()
    )

    last_ids = db.scalars(
        select(func.max(Message.id))
        .where(Message.conversation_id.in_(conv_ids), not_expired(), not_hidden(viewer.id))
        .group_by(Message.conversation_id)
    ).all()
    last_msgs = {
        m.conversation_id: m
        for m in db.scalars(select(Message).where(Message.id.in_(last_ids)).options(*MESSAGE_LOAD_OPTIONS))
    }
    statuses = compute_statuses(
        db, [m.id for m in last_msgs.values() if m.sender_id == viewer.id], viewer
    )

    pinned_rows = list(
        db.scalars(
            select(Message)
            .where(
                Message.conversation_id.in_(conv_ids),
                Message.pinned_at.is_not(None),
                Message.deleted_at.is_(None),
                not_expired(),
                not_hidden(viewer.id),
            )
            .order_by(Message.pinned_at.desc())
            .options(*MESSAGE_LOAD_OPTIONS)
        )
    )
    pinned: dict[int, list[Message]] = {}
    for pm in pinned_rows:
        pinned.setdefault(pm.conversation_id, []).append(pm)
    now = utcnow()
    blocked = set(db.scalars(select(Block.blocked_id).where(Block.blocker_id == viewer.id)))
    out: list[ConversationOut] = []
    for conv in convs:
        mine = my_rows.get(conv.id)
        if mine is None:
            continue
        title, peer = _title_for(conv, viewer.id, contacts)
        last = last_msgs.get(conv.id)
        is_self = conv.type == "direct" and len(conv.members) == 1
        # A timed mute ends by itself once muted_until has passed.
        muted = mine.is_muted and (mine.muted_until is None or mine.muted_until > now)
        out.append(
            ConversationOut(
                id=conv.id,
                type=conv.type,
                title=title,
                description=conv.description,
                avatar_color=peer.avatar_color if peer else (viewer.avatar_color if is_self else conv.avatar_color),
                avatar_url=peer.avatar_url if peer else (viewer.avatar_url if is_self else None),
                is_note_to_self=is_self,
                peer=user_public(peer, contacts) if peer else None,
                members=[
                    MemberOut(user=user_public(m.user, contacts), role=m.role, joined_at=m.joined_at)
                    for m in sorted(conv.members, key=lambda m: (m.role != "admin", m.user.display_name.lower()))
                ],
                my_role=mine.role,
                disappearing_seconds=conv.disappearing_seconds,
                is_muted=muted,
                muted_until=mine.muted_until if muted else None,
                is_pinned=mine.is_pinned,
                is_archived=mine.is_archived,
                marked_unread=mine.marked_unread,
                while_muted=mine.while_muted,
                unread_reminders=mine.unread_reminders,
                chat_color=mine.chat_color,
                pinned_messages=[message_out(pm, viewer.id) for pm in pinned.get(conv.id, [])[:MAX_PINS]],
                is_blocked=bool(peer and peer.id in blocked),
                unread_count=unread.get(conv.id, 0),
                last_read_message_id=mine.last_read_message_id,
                last_message=message_out(last, viewer.id, statuses.get(last.id)) if last else None,
                created_at=conv.created_at,
                last_activity_at=conv.last_activity_at,
            )
        )
    out.sort(key=lambda c: (not c.is_pinned, -c.last_activity_at.timestamp()))
    return out


def list_for_user(db: Session, viewer: User) -> list[ConversationOut]:
    convs = list(
        db.scalars(
            select(Conversation)
            .join(ConversationMember)
            .where(ConversationMember.user_id == viewer.id)
        )
    )
    # A 1:1 chat someone opened with me but never wrote in stays hidden,
    # like Signal: it only appears once the first message arrives.
    hidden = {c.id for c in convs if c.type == "direct" and c.created_by_id != viewer.id}
    # A chat I deleted stays out of the list until a new message arrives.
    hidden |= set(
        db.scalars(
            select(ConversationMember.conversation_id).where(
                ConversationMember.user_id == viewer.id, ConversationMember.cleared_message_id > 0
            )
        )
    )
    return [
        c
        for c in build_conversations(db, viewer, convs)
        if not (c.id in hidden and c.last_message is None)
    ]


def build_one(db: Session, viewer: User, conv: Conversation) -> ConversationOut:
    result = build_conversations(db, viewer, [conv])
    if not result:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conversation not found")
    return result[0]
