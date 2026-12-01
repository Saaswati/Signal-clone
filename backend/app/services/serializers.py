"""ORM -> API model conversion. Kept in one place so REST responses and
WebSocket events always have the same shape."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Attachment, Contact, Message, User
from ..schemas import AttachmentOut, MessageOut, ReactionOut, ReplyPreview, UserMe, UserPublic
from .realtime import manager

class ContactMap(dict[int, str | None]):
    """contact user id -> nickname, plus the owner's private notes."""

    def __init__(self, nicknames=(), notes: dict[int, str] | None = None):
        super().__init__(nicknames)
        self.notes: dict[int, str] = notes or {}


def load_contact_map(db: Session, owner_id: int) -> ContactMap:
    rows = db.execute(
        select(Contact.contact_id, Contact.nickname, Contact.note).where(Contact.owner_id == owner_id)
    ).all()
    return ContactMap({cid: nick for cid, nick, _ in rows}, {cid: note for cid, _, note in rows if note})


def user_public(user: User, contacts: ContactMap | None = None) -> UserPublic:
    contacts = contacts if contacts is not None else ContactMap()
    return UserPublic(
        id=user.id,
        phone=user.phone,
        username=user.username,
        display_name=user.display_name,
        about=user.about,
        avatar_color=user.avatar_color,
        avatar_url=user.avatar_url,
        is_online=manager.is_online(user.id),
        last_seen_at=user.last_seen_at,
        is_contact=user.id in contacts,
        nickname=contacts.get(user.id),
        note=getattr(contacts, "notes", {}).get(user.id),
    )


def user_me(user: User) -> UserMe:
    return UserMe(
        **user_public(user).model_dump(exclude={"is_contact", "nickname"}),
        read_receipts_enabled=user.read_receipts_enabled,
        typing_indicators_enabled=user.typing_indicators_enabled,
        keep_muted_archived=user.keep_muted_archived,
        created_at=user.created_at,
    )


def attachment_out(att: Attachment) -> AttachmentOut:
    return AttachmentOut(
        id=att.id,
        file_name=att.file_name,
        mime_type=att.mime_type,
        size_bytes=att.size_bytes,
        url=f"/uploads/{att.storage_name}",
        is_image=att.mime_type.startswith("image/"),
    )


def _reply_preview(msg: Message | None) -> ReplyPreview | None:
    if msg is None:
        return None
    deleted = msg.deleted_at is not None
    return ReplyPreview(
        id=msg.id,
        sender_id=msg.sender_id,
        body="" if deleted else msg.body[:300],
        deleted=deleted,
        attachment=None if deleted or not msg.attachments else attachment_out(msg.attachments[0]),
    )


def message_out(msg: Message, viewer_id: int, status: str | None = None) -> MessageOut:
    deleted = msg.deleted_at is not None
    is_own = msg.sender_id == viewer_id and msg.kind == "text"
    return MessageOut(
        id=msg.id,
        conversation_id=msg.conversation_id,
        sender_id=msg.sender_id,
        client_id=msg.client_id if is_own else None,
        kind=msg.kind,
        body="" if deleted else msg.body,
        meta=msg.meta,
        reply_to=None if deleted else _reply_preview(msg.reply_to),
        attachments=[] if deleted else [attachment_out(a) for a in msg.attachments],
        reactions=[] if deleted else [ReactionOut(user_id=r.user_id, emoji=r.emoji) for r in msg.reactions],
        created_at=msg.created_at,
        expires_at=msg.expires_at,
        deleted=deleted,
        edited_at=None if deleted else msg.edited_at,
        is_forwarded=msg.is_forwarded,
        status=(status or "sent") if is_own else None,
    )
