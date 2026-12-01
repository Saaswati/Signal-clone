"""Profile, privacy settings and user lookup."""
import re
from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import JSONResponse
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Block, Conversation, ConversationMember, Message, User
from ..schemas import UpdateMe, UserMe, UserPublic
from ..services.conversations import list_for_user, related_user_ids
from ..services.messages import not_hidden
from ..services.realtime import manager
from ..services.security import get_current_user, normalize_phone
from ..services.serializers import load_contact_map, user_me, user_public
from ..services.storage import save_upload

router = APIRouter(prefix="/api/users", tags=["users"])

USERNAME_RE = re.compile(r"^[a-z_][a-z0-9_]{2,26}(\.\d{2,4})?$")


def _broadcast_profile(background: BackgroundTasks, db: Session, user: User) -> None:
    background.add_task(
        manager.send_to_users,
        related_user_ids(db, user.id),
        {"type": "user.updated", "user": user_public(user).model_dump(mode="json")},
    )


@router.get("/me", response_model=UserMe)
def get_me(me: User = Depends(get_current_user)):
    return user_me(me)


@router.patch("/me", response_model=UserMe)
def update_me(
    body: UpdateMe,
    background: BackgroundTasks,
    me: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    if "username" in data:
        username = (data.pop("username") or "").strip().lower() or None
        if username is not None:
            if not USERNAME_RE.match(username):
                raise HTTPException(
                    status.HTTP_422_UNPROCESSABLE_ENTITY,
                    "Usernames are 3–27 letters, numbers or underscores, optionally followed by .digits",
                )
            taken = db.scalar(select(User.id).where(User.username == username, User.id != me.id))
            if taken:
                raise HTTPException(status.HTTP_409_CONFLICT, "This username is taken")
        me.username = username
    if data.pop("remove_avatar", False):
        me.avatar_url = None
    for field in ("display_name", "about"):
        if field in data and data[field] is not None:
            data[field] = data[field].strip()
    for field, value in data.items():
        if value is not None:
            setattr(me, field, value)
    db.commit()
    _broadcast_profile(background, db, me)
    return user_me(me)


@router.post("/me/avatar", response_model=UserMe)
async def upload_avatar(
    background: BackgroundTasks,
    file: UploadFile = File(...),
    me: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    storage_name, _, _ = await save_upload(file, images_only=True)
    me.avatar_url = f"/uploads/{storage_name}"
    db.commit()
    _broadcast_profile(background, db, me)
    return user_me(me)


@router.get("/lookup", response_model=UserPublic)
def lookup(
    phone: str | None = Query(default=None),
    username: str | None = Query(default=None),
    me: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Exact-match discovery, like Signal's "Find by phone number/username".
    No fuzzy search over all users, to avoid enumerating the directory."""
    if phone:
        user = db.scalar(select(User).where(User.phone == normalize_phone(phone)))
    elif username:
        user = db.scalar(select(User).where(User.username == username.strip().lstrip("@").lower()))
    else:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Provide a phone or username")
    if user is None or not user.display_name:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "This person isn't using Signal")
    return user_public(user, load_contact_map(db, me.id))


@router.get("/me/export")
def export_chat_history(me: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Settings → Chats → Export chat history: a machine-readable JSON copy
    of every chat. Like Signal, disappearing messages are not exported, and
    neither are messages deleted for everyone or deleted for me."""
    convs = list_for_user(db, me)
    names = {m.user.id: m.user.display_name for c in convs for m in c.members}
    names[me.id] = me.display_name
    msgs = db.scalars(
        select(Message)
        .where(
            Message.conversation_id.in_([c.id for c in convs]),
            Message.kind == "text",
            Message.deleted_at.is_(None),
            Message.expires_at.is_(None),
            not_hidden(me.id),
        )
        .order_by(Message.id)
    ).all()
    by_conv: dict[int, list[dict]] = {}
    for m in msgs:
        by_conv.setdefault(m.conversation_id, []).append(
            {
                "id": m.id,
                "sent_at": m.created_at.isoformat() + "Z",
                "from": "me" if m.sender_id == me.id else names.get(m.sender_id or 0, "Unknown"),
                "body": m.body,
                "edited_at": m.edited_at.isoformat() + "Z" if m.edited_at else None,
                "forwarded": m.is_forwarded,
                "reply_to_id": m.reply_to_id,
                "attachments": [a.file_name for a in m.attachments],
                "reactions": [{"from": names.get(r.user_id, "Unknown"), "emoji": r.emoji} for r in m.reactions],
            }
        )
    payload = {
        "format": "signal-clone-export",
        "version": 1,
        "exported_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "account": {"phone": me.phone, "username": me.username, "display_name": me.display_name},
        "conversations": [
            {
                "id": c.id,
                "type": "note_to_self" if c.is_note_to_self else c.type,
                "title": c.title,
                "members": [m.user.display_name for m in c.members],
                "messages": by_conv.get(c.id, []),
            }
            for c in convs
        ],
    }
    return JSONResponse(
        payload, headers={"Content-Disposition": 'attachment; filename="signal-chat-export.json"'}
    )


# ---------------------------------------------------------------- blocking
@router.put("/{user_id}/block", status_code=status.HTTP_204_NO_CONTENT)
def block_user(
    user_id: int, background: BackgroundTasks, me: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    """Block someone: you stop receiving their messages and can't message them."""
    if user_id == me.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You can't block yourself")
    if db.get(User, user_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    if not db.get(Block, (me.id, user_id)):
        db.add(Block(blocker_id=me.id, blocked_id=user_id))
        db.commit()
    _notify_direct_changed(background, db, me.id, user_id)


@router.delete("/{user_id}/block", status_code=status.HTTP_204_NO_CONTENT)
def unblock_user(
    user_id: int, background: BackgroundTasks, me: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    db.execute(delete(Block).where(Block.blocker_id == me.id, Block.blocked_id == user_id))
    db.commit()
    _notify_direct_changed(background, db, me.id, user_id)


def _notify_direct_changed(background: BackgroundTasks, db: Session, me_id: int, other_id: int) -> None:
    """Tell my other tabs the 1:1 chat with this person changed (blocked flag)."""
    mine = select(ConversationMember.conversation_id).where(ConversationMember.user_id == me_id)
    theirs = select(ConversationMember.conversation_id).where(ConversationMember.user_id == other_id)
    conv_id = db.scalar(
        select(Conversation.id).where(Conversation.type == "direct", Conversation.id.in_(mine), Conversation.id.in_(theirs))
    )
    if conv_id:
        background.add_task(
            manager.send_many, [([me_id], {"type": "conversation.changed", "conversation_id": conv_id})]
        )
