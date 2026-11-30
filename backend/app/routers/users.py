"""Profile, privacy settings and user lookup."""
import re

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import User
from ..schemas import UpdateMe, UserMe, UserPublic
from ..services.conversations import related_user_ids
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
