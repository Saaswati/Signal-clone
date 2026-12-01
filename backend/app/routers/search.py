"""Unified search, grouped the way Signal's search results are:
Chats, Contacts, Messages."""
from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Contact, ConversationMember, Message, User
from ..schemas import MessageSearchHit, SearchResult
from ..services.conversations import list_for_user
from ..services.security import get_current_user
from ..services.messages import MESSAGE_LOAD_OPTIONS, compute_statuses, not_expired, not_hidden
from ..services.serializers import load_contact_map, message_out, user_public

router = APIRouter(prefix="/api/search", tags=["search"])


@router.get("", response_model=SearchResult)
def search(
    q: str = Query(min_length=1, max_length=100),
    me: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    needle = q.strip().lower()
    convs = list_for_user(db, me)

    def conv_matches(c) -> bool:
        if needle in c.title.lower():
            return True
        # Groups also match on member names, like Signal.
        return c.type == "group" and any(needle in m.user.display_name.lower() for m in c.members)

    chat_hits = [c for c in convs if conv_matches(c)]
    titles = {c.id: c.title for c in convs}

    contacts = load_contact_map(db, me.id)
    contact_users = db.scalars(
        select(User).join(Contact, Contact.contact_id == User.id).where(Contact.owner_id == me.id)
    ).all()
    # Contacts that already appear as a direct chat are shown under Chats only.
    direct_peer_ids = {c.peer.id for c in chat_hits if c.peer}
    contact_hits = [
        user_public(u, contacts)
        for u in contact_users
        if u.id not in direct_peer_ids
        and (
            needle in (contacts.get(u.id) or "").lower()
            or needle in u.display_name.lower()
            or needle in u.phone
            or (u.username and needle in u.username)
        )
    ]

    my_convs = select(ConversationMember.conversation_id).where(ConversationMember.user_id == me.id)
    msgs = db.scalars(
        select(Message)
        .where(
            Message.conversation_id.in_(my_convs),
            Message.kind == "text",
            Message.deleted_at.is_(None),
            not_expired(),
            not_hidden(me.id),
            Message.body.ilike(f"%{needle}%"),
        )
        .order_by(Message.id.desc())
        .limit(30)
        .options(*MESSAGE_LOAD_OPTIONS)
    ).all()
    statuses = compute_statuses(db, [m.id for m in msgs if m.sender_id == me.id], me)
    message_hits = [
        MessageSearchHit(
            conversation_id=m.conversation_id,
            conversation_title=titles.get(m.conversation_id, ""),
            message=message_out(m, me.id, statuses.get(m.id)),
        )
        for m in msgs
    ]
    return SearchResult(conversations=chat_hits, contacts=contact_hits, messages=message_hits)
