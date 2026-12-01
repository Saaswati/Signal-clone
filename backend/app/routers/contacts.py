"""The user's address book."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..models import Contact, User
from ..schemas import ContactCreate, UserPublic
from ..services.security import get_current_user, normalize_phone
from ..services.serializers import ContactMap, load_contact_map, user_public

router = APIRouter(prefix="/api/contacts", tags=["contacts"])


@router.get("", response_model=list[UserPublic])
def list_contacts(me: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Contact).where(Contact.owner_id == me.id).options(joinedload(Contact.contact))
    ).all()
    contacts = ContactMap({c.contact_id: c.nickname for c in rows}, {c.contact_id: c.note for c in rows if c.note})
    users = sorted((c.contact for c in rows), key=lambda u: (contacts[u.id] or u.display_name).lower())
    return [user_public(u, contacts) for u in users]


@router.post("", response_model=UserPublic, status_code=status.HTTP_201_CREATED)
def add_contact(body: ContactCreate, me: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if body.phone:
        target = db.scalar(select(User).where(User.phone == normalize_phone(body.phone)))
    elif body.username:
        target = db.scalar(select(User).where(User.username == body.username.strip().lstrip("@").lower()))
    else:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Provide a phone number or username")
    if target is None or not target.display_name:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "This person isn't using Signal")
    if target.id == me.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You can't add yourself as a contact")

    existing = db.scalar(select(Contact).where(Contact.owner_id == me.id, Contact.contact_id == target.id))
    if existing:
        if body.nickname is not None:
            existing.nickname = body.nickname.strip() or None
        if body.note is not None:
            existing.note = body.note.strip() or None
    else:
        db.add(
            Contact(
                owner_id=me.id,
                contact_id=target.id,
                nickname=(body.nickname or "").strip() or None,
                note=(body.note or "").strip() or None,
            )
        )
    db.commit()
    return user_public(target, load_contact_map(db, me.id))


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_contact(user_id: int, me: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.execute(delete(Contact).where(Contact.owner_id == me.id, Contact.contact_id == user_id))
    db.commit()
