"""Database schema.

Entity overview
---------------
users ──< auth_sessions            a user can be logged in on many devices
users ──< contacts >── users       directed "address book" edge (owner -> contact)
users ──< conversation_members >── conversations
conversations ──< messages ──< message_receipts   one receipt row per recipient
                         ├──< reactions            max one reaction per user per message
                         ├──< attachments
                         ├──< hidden_messages      "delete for me", per user
  users ──< blocks (blocker_id, blocked_id)          1:1 blocking
                         └── reply_to (self FK)    quoted replies

Direct and group chats share the same `conversations` table; `type`
distinguishes them. A direct chat stores a canonical `direct_key`
("<lower_id>:<higher_id>") with a UNIQUE constraint so two users can never
end up with two separate 1:1 threads.
"""
from datetime import datetime, timezone

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def utcnow() -> datetime:
    """Naive UTC timestamp (SQLite has no timezone type)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    phone: Mapped[str] = mapped_column(String(20), unique=True, index=True)
    username: Mapped[str | None] = mapped_column(String(32), unique=True, nullable=True)
    display_name: Mapped[str] = mapped_column(String(64), default="")
    about: Mapped[str] = mapped_column(String(140), default="")
    avatar_color: Mapped[str] = mapped_column(String(8), default="A100")
    avatar_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # Privacy settings. These are enforced server-side, like Signal does.
    read_receipts_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    typing_indicators_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    # Settings → Chats: muted chats stay archived when new messages arrive.
    keep_muted_archived: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    sessions: Mapped[list["AuthSession"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class AuthSession(Base):
    """A login on one device. Only a SHA-256 hash of the bearer token is
    stored, so a leaked database does not leak usable tokens."""

    __tablename__ = "auth_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime)

    user: Mapped[User] = relationship(back_populates="sessions")


class Contact(Base):
    __tablename__ = "contacts"
    __table_args__ = (
        UniqueConstraint("owner_id", "contact_id", name="uq_contact_pair"),
        CheckConstraint("owner_id <> contact_id", name="ck_contact_not_self"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    contact_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    nickname: Mapped[str | None] = mapped_column(String(64), nullable=True)
    # Private note about this contact, only visible to the owner.
    note: Mapped[str | None] = mapped_column(String(240), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    contact: Mapped[User] = relationship(foreign_keys=[contact_id])


class Conversation(Base):
    __tablename__ = "conversations"
    __table_args__ = (CheckConstraint("type IN ('direct','group')", name="ck_conversation_type"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    type: Mapped[str] = mapped_column(String(8))
    title: Mapped[str | None] = mapped_column(String(64), nullable=True)  # groups only
    description: Mapped[str] = mapped_column(String(480), default="")
    avatar_color: Mapped[str] = mapped_column(String(8), default="A100")
    direct_key: Mapped[str | None] = mapped_column(String(32), unique=True, nullable=True)
    created_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    # 0 = off. Applies to messages sent after the timer was set.
    disappearing_seconds: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    # Denormalised for cheap "sort by most recent activity".
    last_activity_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)

    members: Mapped[list["ConversationMember"]] = relationship(
        back_populates="conversation", cascade="all, delete-orphan"
    )


class ConversationMember(Base):
    __tablename__ = "conversation_members"
    __table_args__ = (
        UniqueConstraint("conversation_id", "user_id", name="uq_member"),
        CheckConstraint("role IN ('admin','member')", name="ck_member_role"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    conversation_id: Mapped[int] = mapped_column(
        ForeignKey("conversations.id", ondelete="CASCADE"), index=True
    )
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(8), default="member")
    joined_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    # Read pointer: everything with id <= this is read by this member.
    # Unread count = messages after the pointer not sent by the member.
    last_read_message_id: Mapped[int] = mapped_column(Integer, default=0)
    is_muted: Mapped[bool] = mapped_column(Boolean, default=False)
    # Timed mute: muted until this moment. None with is_muted = muted "Always".
    muted_until: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    # "Mark as unread": shows an unread dot until the chat is opened again.
    marked_unread: Mapped[bool] = mapped_column(Boolean, default=False)
    # "Delete" chat for me: messages with id <= this are hidden for this member.
    cleared_message_id: Mapped[int] = mapped_column(Integer, default=0)
    # Notifications page: what still notifies while muted, and periodic
    # reminders about unread messages in a muted chat.
    while_muted: Mapped[str] = mapped_column(String(16), default="none")
    unread_reminders: Mapped[bool] = mapped_column(Boolean, default=False)
    # Per-chat bubble colour: a palette id ("crimson") or a custom "#rrggbb".
    # None = use the app-wide chat colour. Only the member sees it.
    chat_color: Mapped[str | None] = mapped_column(String(32), nullable=True)
    is_pinned: Mapped[bool] = mapped_column(Boolean, default=False)
    is_archived: Mapped[bool] = mapped_column(Boolean, default=False)

    conversation: Mapped[Conversation] = relationship(back_populates="members")
    user: Mapped[User] = relationship()


class Message(Base):
    __tablename__ = "messages"
    __table_args__ = (
        CheckConstraint("kind IN ('text','system')", name="ck_message_kind"),
        # Idempotency: a client retrying the same send does not create a duplicate.
        UniqueConstraint("sender_id", "client_id", name="uq_message_client_id"),
        Index("ix_messages_conversation_id_id", "conversation_id", "id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    conversation_id: Mapped[int] = mapped_column(ForeignKey("conversations.id", ondelete="CASCADE"))
    sender_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    client_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    kind: Mapped[str] = mapped_column(String(8), default="text")
    body: Mapped[str] = mapped_column(Text, default="")
    # Structured payload for system messages, e.g.
    # {"event": "member_added", "actor_id": 1, "target_ids": [4, 5]}
    # Stored structurally so each viewer can render "You added Meera".
    meta: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    reply_to_id: Mapped[int | None] = mapped_column(
        ForeignKey("messages.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True, index=True)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    # Set when the sender edits the text (Signal shows "Edited").
    edited_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    is_forwarded: Mapped[bool] = mapped_column(Boolean, default=False)
    # Pinned to the top of the chat for everyone (Signal allows 3 per chat).
    pinned_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    pinned_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    sender: Mapped[User | None] = relationship(foreign_keys=[sender_id])
    reply_to: Mapped["Message | None"] = relationship(remote_side=[id])
    receipts: Mapped[list["MessageReceipt"]] = relationship(
        back_populates="message", cascade="all, delete-orphan"
    )
    reactions: Mapped[list["Reaction"]] = relationship(
        back_populates="message", cascade="all, delete-orphan"
    )
    attachments: Mapped[list["Attachment"]] = relationship(
        back_populates="message", cascade="all, delete-orphan"
    )


class MessageReceipt(Base):
    """Per-recipient delivery state. Sender status is derived from these:
    sent = row exists, delivered = all recipients delivered, read = all read."""

    __tablename__ = "message_receipts"

    message_id: Mapped[int] = mapped_column(
        ForeignKey("messages.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    read_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    message: Mapped[Message] = relationship(back_populates="receipts")


class Block(Base):
    """A user blocking another user (1:1). Messages from the blocked person
    are stored but hidden from the blocker and never delivered to them;
    the blocker can't message the blocked person until they unblock."""

    __tablename__ = "blocks"
    __table_args__ = (CheckConstraint("blocker_id <> blocked_id", name="ck_block_not_self"),)

    blocker_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    blocked_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class HiddenMessage(Base):
    """"Delete for me": the message stays for everyone else, but is hidden
    from this one user's history, previews, unread counts and search."""

    __tablename__ = "hidden_messages"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    message_id: Mapped[int] = mapped_column(
        ForeignKey("messages.id", ondelete="CASCADE"), primary_key=True
    )
    hidden_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Reaction(Base):
    __tablename__ = "reactions"
    __table_args__ = (UniqueConstraint("message_id", "user_id", name="uq_reaction_per_user"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    message_id: Mapped[int] = mapped_column(ForeignKey("messages.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    emoji: Mapped[str] = mapped_column(String(16))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    message: Mapped[Message] = relationship(back_populates="reactions")


class Attachment(Base):
    """Uploaded first (message_id NULL), then linked when the message is sent."""

    __tablename__ = "attachments"

    id: Mapped[int] = mapped_column(primary_key=True)
    uploader_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    message_id: Mapped[int | None] = mapped_column(
        ForeignKey("messages.id", ondelete="CASCADE"), nullable=True, index=True
    )
    file_name: Mapped[str] = mapped_column(String(255))
    mime_type: Mapped[str] = mapped_column(String(100))
    size_bytes: Mapped[int] = mapped_column(Integer)
    storage_name: Mapped[str] = mapped_column(String(80), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    message: Mapped[Message | None] = relationship(back_populates="attachments")
