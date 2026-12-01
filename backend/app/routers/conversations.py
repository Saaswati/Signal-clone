"""Conversations (direct + group) and group membership management."""
from datetime import timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Conversation, ConversationMember, Message, User, utcnow
from ..schemas import (
    AddMembers,
    ConversationOut,
    ConversationUpdate,
    DirectCreate,
    GroupCreate,
    MembershipUpdate,
    RoleUpdate,
)
from ..services import conversations as svc
from ..services.messages import Event, create_system_message, load_message, member_ids
from ..services.realtime import manager
from ..services.security import get_current_user
from ..services.serializers import message_out

router = APIRouter(prefix="/api/conversations", tags=["conversations"])


def _changed(user_ids: list[int], conversation_id: int) -> Event:
    return (user_ids, {"type": "conversation.changed", "conversation_id": conversation_id})


def _system_event(db: Session, msg: Message, user_ids: list[int]) -> Event:
    loaded = load_message(db, msg.id)
    assert loaded is not None
    return (user_ids, {"type": "message.new", "message": message_out(loaded, -1).model_dump(mode="json")})


@router.get("", response_model=list[ConversationOut])
def list_conversations(me: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return svc.list_for_user(db, me)


@router.post("/direct", response_model=ConversationOut)
def open_direct(body: DirectCreate, me: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Get-or-create the 1:1 chat with a user (or Note to Self with yourself)."""
    conv, _ = svc.get_or_create_direct(db, me, body.user_id)
    return svc.build_one(db, me, conv)


@router.post("/group", response_model=ConversationOut, status_code=status.HTTP_201_CREATED)
def create_group(
    body: GroupCreate,
    background: BackgroundTasks,
    me: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = svc.create_group(db, me, body)
    others = [uid for uid in member_ids(db, conv.id) if uid != me.id]
    background.add_task(manager.send_many, [_changed(others, conv.id)])
    return svc.build_one(db, me, conv)


@router.get("/{conversation_id}", response_model=ConversationOut)
def get_conversation(conversation_id: int, me: User = Depends(get_current_user), db: Session = Depends(get_db)):
    member = svc.get_membership(db, conversation_id, me.id)
    return svc.build_one(db, me, member.conversation)


@router.patch("/{conversation_id}", response_model=ConversationOut)
def update_conversation(
    conversation_id: int,
    body: ConversationUpdate,
    background: BackgroundTasks,
    me: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member = svc.get_membership(db, conversation_id, me.id)
    conv = member.conversation
    data = body.model_dump(exclude_unset=True)
    system_msgs: list[Message] = []

    group_fields = {k: v for k, v in data.items() if k in ("title", "description", "avatar_color") and v is not None}
    if group_fields:
        svc.require_group_admin(member)
        if "title" in group_fields and group_fields["title"].strip() != conv.title:
            conv.title = group_fields["title"].strip()
            system_msgs.append(create_system_message(db, conv, me.id, "title_changed", title=conv.title))
        if "description" in group_fields:
            conv.description = group_fields["description"].strip()
        if "avatar_color" in group_fields:
            conv.avatar_color = group_fields["avatar_color"]

    # Any member may change the disappearing timer (Signal's default).
    seconds = data.get("disappearing_seconds")
    if seconds is not None and seconds != conv.disappearing_seconds:
        conv.disappearing_seconds = seconds
        system_msgs.append(create_system_message(db, conv, me.id, "timer_changed", seconds=seconds))

    db.commit()
    everyone = member_ids(db, conv.id)
    events = [_system_event(db, m, everyone) for m in system_msgs]
    events.append(_changed(everyone, conv.id))
    background.add_task(manager.send_many, events)
    return svc.build_one(db, me, conv)


@router.patch("/{conversation_id}/me", response_model=ConversationOut)
def update_my_membership(
    conversation_id: int,
    body: MembershipUpdate,
    background: BackgroundTasks,
    me: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Per-user chat settings: mute (optionally until a time), pin, archive,
    mark as unread."""
    member = svc.get_membership(db, conversation_id, me.id)
    fields = body.model_dump(exclude_unset=True)
    until = fields.pop("muted_until", None)
    if "chat_color" in fields:
        member.chat_color = fields.pop("chat_color") or None
    for field, value in fields.items():
        if value is not None:
            setattr(member, field, value)
    if body.is_muted is not None:
        # Store naive UTC like every other timestamp; None = muted "Always".
        if body.is_muted and until is not None:
            if until.tzinfo is not None:
                until = until.astimezone(timezone.utc).replace(tzinfo=None)
            if until <= utcnow():
                raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Pick a time in the future")
            member.muted_until = until
        else:
            member.muted_until = None
    db.commit()
    background.add_task(manager.send_many, [_changed([me.id], conversation_id)])
    return svc.build_one(db, me, member.conversation)


@router.delete("/{conversation_id}/messages", status_code=status.HTTP_204_NO_CONTENT)
def delete_chat_for_me(
    conversation_id: int,
    background: BackgroundTasks,
    me: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Signal's "Delete" chat: clear the history for me only. The chat leaves
    my list and comes back, empty above the new message, if someone writes."""
    member = svc.get_membership(db, conversation_id, me.id)
    last_id = db.scalar(select(func.max(Message.id)).where(Message.conversation_id == conversation_id)) or 0
    member.cleared_message_id = max(member.cleared_message_id, last_id, 1)
    member.last_read_message_id = max(member.last_read_message_id, last_id)
    member.is_pinned = False
    member.marked_unread = False
    db.commit()
    background.add_task(manager.send_many, [_changed([me.id], conversation_id)])


# ---------------------------------------------------------------- members
@router.post("/{conversation_id}/members", response_model=ConversationOut)
def add_members(
    conversation_id: int,
    body: AddMembers,
    background: BackgroundTasks,
    me: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member = svc.get_membership(db, conversation_id, me.id)
    svc.require_group_admin(member)
    conv = member.conversation
    current = set(member_ids(db, conv.id))
    new_ids = sorted(set(body.user_ids) - current)
    if not new_ids:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Those people are already in the group")
    found = set(db.scalars(select(User.id).where(User.id.in_(new_ids))))
    if found != set(new_ids):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Unknown user")

    # New members start "caught up" so they don't get a badge for history.
    last_id = db.scalar(select(Message.id).where(Message.conversation_id == conv.id).order_by(Message.id.desc())) or 0
    db.add_all(
        ConversationMember(conversation_id=conv.id, user_id=uid, role="member", last_read_message_id=last_id)
        for uid in new_ids
    )
    msg = create_system_message(db, conv, me.id, "member_added", target_ids=new_ids)
    db.commit()

    everyone = member_ids(db, conv.id)
    background.add_task(manager.send_many, [_system_event(db, msg, everyone), _changed(everyone, conv.id)])
    return svc.build_one(db, me, conv)


@router.delete("/{conversation_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_member(
    conversation_id: int,
    user_id: int,
    background: BackgroundTasks,
    me: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Admins remove others; anyone can remove themselves (leave group)."""
    member = svc.get_membership(db, conversation_id, me.id)
    conv = member.conversation
    if conv.type != "group":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You can only leave groups")
    leaving = user_id == me.id
    if not leaving:
        svc.require_group_admin(member)
    target = svc.get_membership(db, conversation_id, user_id)

    db.delete(target)
    db.flush()
    remaining = list(
        db.scalars(
            select(ConversationMember)
            .where(ConversationMember.conversation_id == conv.id)
            .order_by(ConversationMember.joined_at)
        )
    )
    # A group must always keep an admin: promote the longest-standing member.
    if remaining and not any(m.role == "admin" for m in remaining):
        remaining[0].role = "admin"

    msg = create_system_message(
        db, conv, me.id, "member_left" if leaving else "member_removed", target_ids=[user_id]
    )
    db.commit()

    everyone = [m.user_id for m in remaining]
    background.add_task(
        manager.send_many,
        [
            ([user_id], {"type": "conversation.removed", "conversation_id": conv.id}),
            _system_event(db, msg, everyone),
            _changed(everyone, conv.id),
        ],
    )


@router.patch("/{conversation_id}/members/{user_id}", response_model=ConversationOut)
def change_role(
    conversation_id: int,
    user_id: int,
    body: RoleUpdate,
    background: BackgroundTasks,
    me: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member = svc.get_membership(db, conversation_id, me.id)
    svc.require_group_admin(member)
    target = svc.get_membership(db, conversation_id, user_id)
    conv = member.conversation
    if target.role != body.role:
        if body.role == "member":
            admins = db.scalars(
                select(ConversationMember).where(
                    ConversationMember.conversation_id == conv.id, ConversationMember.role == "admin"
                )
            ).all()
            if len(admins) <= 1:
                raise HTTPException(status.HTTP_400_BAD_REQUEST, "A group needs at least one admin")
        target.role = body.role
        msg = create_system_message(db, conv, me.id, "role_changed", target_ids=[user_id], role=body.role)
        db.commit()
        everyone = member_ids(db, conv.id)
        background.add_task(manager.send_many, [_system_event(db, msg, everyone), _changed(everyone, conv.id)])
    return svc.build_one(db, me, conv)
