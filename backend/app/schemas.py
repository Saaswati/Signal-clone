"""Pydantic request/response models (the API contract)."""
from datetime import datetime, timezone
from typing import Annotated, Literal

from pydantic import BaseModel, Field, PlainSerializer


def _iso_utc(dt: datetime) -> str:
    # The DB stores naive UTC; make that explicit on the wire with a "Z".
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


UTCDateTime = Annotated[datetime, PlainSerializer(_iso_utc, return_type=str)]
MessageStatus = Literal["sent", "delivered", "read"]
AvatarColor = Annotated[str, Field(pattern=r"^A1[0-9]0$")]


# ---------- Users & auth ----------
class UserPublic(BaseModel):
    id: int
    phone: str
    username: str | None
    display_name: str
    about: str
    avatar_color: str
    avatar_url: str | None
    is_online: bool
    last_seen_at: UTCDateTime
    is_contact: bool = False
    nickname: str | None = None
    note: str | None = None


class UserMe(UserPublic):
    read_receipts_enabled: bool
    typing_indicators_enabled: bool
    keep_muted_archived: bool = False
    created_at: UTCDateTime


class OtpRequest(BaseModel):
    phone: str = Field(min_length=6, max_length=24)


class OtpSent(BaseModel):
    phone: str
    is_registered: bool
    # Verification is mocked; the code is returned so the UI can hint it.
    dev_code: str


class OtpVerify(BaseModel):
    phone: str = Field(min_length=6, max_length=24)
    code: str = Field(min_length=6, max_length=6)


class AuthResult(BaseModel):
    token: str
    user: UserMe
    is_new_user: bool


class UpdateMe(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=64)
    about: str | None = Field(default=None, max_length=140)
    username: str | None = Field(default=None, max_length=32)
    avatar_color: AvatarColor | None = None
    remove_avatar: bool = False
    read_receipts_enabled: bool | None = None
    typing_indicators_enabled: bool | None = None
    keep_muted_archived: bool | None = None


# ---------- Contacts ----------
class ContactCreate(BaseModel):
    phone: str | None = None
    username: str | None = None
    nickname: str | None = Field(default=None, max_length=64)
    note: str | None = Field(default=None, max_length=240)


# ---------- Messages ----------
class AttachmentOut(BaseModel):
    id: int
    file_name: str
    mime_type: str
    size_bytes: int
    url: str
    is_image: bool


class ReactionOut(BaseModel):
    user_id: int
    emoji: str


class ReplyPreview(BaseModel):
    id: int
    sender_id: int | None
    body: str
    deleted: bool
    attachment: AttachmentOut | None


class MessageOut(BaseModel):
    id: int
    conversation_id: int
    sender_id: int | None
    client_id: str | None
    kind: Literal["text", "system"]
    body: str
    meta: dict | None
    reply_to: ReplyPreview | None
    attachments: list[AttachmentOut]
    reactions: list[ReactionOut]
    created_at: UTCDateTime
    expires_at: UTCDateTime | None
    deleted: bool
    edited_at: UTCDateTime | None = None
    is_forwarded: bool = False
    # Only populated for the viewer's own messages.
    status: MessageStatus | None


class SendMessage(BaseModel):
    body: str = Field(default="", max_length=4000)
    client_id: str | None = Field(default=None, max_length=64)
    reply_to_id: int | None = None
    attachment_ids: list[int] = Field(default_factory=list, max_length=10)


class EditMessage(BaseModel):
    body: str = Field(min_length=1, max_length=4000)


class ForwardMessage(BaseModel):
    conversation_ids: list[int] = Field(min_length=1, max_length=10)


class ReadUpTo(BaseModel):
    message_id: int


class ReactionIn(BaseModel):
    emoji: str = Field(min_length=1, max_length=16)


class MessagePage(BaseModel):
    messages: list[MessageOut]
    has_more: bool


# ---------- Conversations ----------
class MemberOut(BaseModel):
    user: UserPublic
    role: Literal["admin", "member"]
    joined_at: UTCDateTime


class ConversationOut(BaseModel):
    id: int
    type: Literal["direct", "group"]
    title: str
    description: str
    avatar_color: str
    avatar_url: str | None
    is_note_to_self: bool
    peer: UserPublic | None
    members: list[MemberOut]
    my_role: Literal["admin", "member"]
    disappearing_seconds: int
    is_muted: bool
    muted_until: UTCDateTime | None = None
    is_pinned: bool
    is_archived: bool
    marked_unread: bool = False
    while_muted: Literal["none", "mentions", "calls", "mentions_calls"] = "none"
    unread_reminders: bool = False
    chat_color: str | None = None
    # Pinned messages, most recently pinned first (max 3).
    pinned_messages: list["MessageOut"] = Field(default_factory=list)
    # 1:1 chats: I have blocked the other person.
    is_blocked: bool = False
    unread_count: int
    last_read_message_id: int
    last_message: MessageOut | None
    created_at: UTCDateTime
    last_activity_at: UTCDateTime


class DirectCreate(BaseModel):
    user_id: int


class GroupCreate(BaseModel):
    title: str = Field(min_length=1, max_length=64)
    member_ids: list[int] = Field(default_factory=list, max_length=200)
    description: str = Field(default="", max_length=480)
    avatar_color: AvatarColor | None = None


class ConversationUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=64)
    description: str | None = Field(default=None, max_length=480)
    avatar_color: AvatarColor | None = None
    disappearing_seconds: int | None = Field(default=None, ge=0, le=60 * 60 * 24 * 28)


class MembershipUpdate(BaseModel):
    is_muted: bool | None = None
    # With is_muted=true: when the mute ends. Omitted/null = muted "Always".
    muted_until: datetime | None = None
    marked_unread: bool | None = None
    while_muted: Literal["none", "mentions", "calls", "mentions_calls"] | None = None
    unread_reminders: bool | None = None
    # Palette id or "#rrggbb"; "" resets to the app-wide colour.
    chat_color: str | None = Field(default=None, pattern=r"^(|[a-z_]{2,24}|#[0-9a-fA-F]{6})$")
    is_pinned: bool | None = None
    is_archived: bool | None = None


class AddMembers(BaseModel):
    user_ids: list[int] = Field(min_length=1, max_length=200)


class RoleUpdate(BaseModel):
    role: Literal["admin", "member"]


# ---------- Search ----------
class MessageSearchHit(BaseModel):
    conversation_id: int
    conversation_title: str
    message: MessageOut


class SearchResult(BaseModel):
    conversations: list[ConversationOut]
    contacts: list[UserPublic]
    messages: list[MessageSearchHit]
