"""Message history, sending, read receipts, reactions, deletion, uploads."""
from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Attachment, Message, User
from ..schemas import AttachmentOut, MessageOut, MessagePage, ReactionIn, ReadUpTo, SendMessage
from ..services import messages as svc
from ..services.conversations import get_membership
from ..services.realtime import manager
from ..services.security import get_current_user
from ..services.serializers import attachment_out, message_out
from ..services.storage import save_upload

router = APIRouter(prefix="/api", tags=["messages"])


@router.get("/conversations/{conversation_id}/messages", response_model=MessagePage)
def list_messages(
    conversation_id: int,
    before: int | None = Query(default=None, description="Return messages with id < before"),
    limit: int = Query(default=50, ge=1, le=200),
    me: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Keyset pagination, newest page first; returned in chronological order."""
    get_membership(db, conversation_id, me.id)
    q = select(Message).where(Message.conversation_id == conversation_id, svc.not_expired())
    if before is not None:
        q = q.where(Message.id < before)
    rows = list(db.scalars(q.order_by(Message.id.desc()).limit(limit + 1).options(*svc.MESSAGE_LOAD_OPTIONS)))
    has_more = len(rows) > limit
    rows = list(reversed(rows[:limit]))
    statuses = svc.compute_statuses(db, [m.id for m in rows if m.sender_id == me.id], me)
    return MessagePage(messages=[message_out(m, me.id, statuses.get(m.id)) for m in rows], has_more=has_more)


@router.post(
    "/conversations/{conversation_id}/messages",
    response_model=MessageOut,
    status_code=status.HTTP_201_CREATED,
)
def send_message(
    conversation_id: int,
    body: SendMessage,
    background: BackgroundTasks,
    me: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member = get_membership(db, conversation_id, me.id)
    msg, events = svc.create_message(db, member.conversation, me, body)
    # Fan-out runs after the response is sent, off the request's critical path.
    background.add_task(manager.send_many, events)
    statuses = svc.compute_statuses(db, [msg.id], me)
    return message_out(msg, me.id, statuses[msg.id])


@router.post("/conversations/{conversation_id}/read", status_code=status.HTTP_204_NO_CONTENT)
def mark_read(
    conversation_id: int,
    body: ReadUpTo,
    background: BackgroundTasks,
    me: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member = get_membership(db, conversation_id, me.id)
    background.add_task(manager.send_many, svc.mark_read(db, me, member, body.message_id))


def _own_visible_message(db: Session, message_id: int, me: User) -> Message:
    msg = svc.load_message(db, message_id)
    if msg is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Message not found")
    get_membership(db, msg.conversation_id, me.id)
    return msg


@router.put("/messages/{message_id}/reaction", status_code=status.HTTP_204_NO_CONTENT)
def react(
    message_id: int,
    body: ReactionIn,
    background: BackgroundTasks,
    me: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    msg = _own_visible_message(db, message_id, me)
    if msg.deleted_at or msg.kind != "text":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Can't react to this message")
    background.add_task(manager.send_many, svc.set_reaction(db, msg, me, body.emoji))


@router.delete("/messages/{message_id}/reaction", status_code=status.HTTP_204_NO_CONTENT)
def unreact(
    message_id: int,
    background: BackgroundTasks,
    me: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    msg = _own_visible_message(db, message_id, me)
    background.add_task(manager.send_many, svc.set_reaction(db, msg, me, None))


@router.delete("/messages/{message_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_message(
    message_id: int,
    background: BackgroundTasks,
    me: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete for everyone — only the sender may do this."""
    msg = _own_visible_message(db, message_id, me)
    if msg.sender_id != me.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You can only delete your own messages")
    if msg.deleted_at is None:
        background.add_task(manager.send_many, svc.delete_for_everyone(db, msg))


@router.post("/attachments", response_model=AttachmentOut, status_code=status.HTTP_201_CREATED)
async def upload_attachment(
    file: UploadFile = File(...),
    me: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Step 1 of sending a file: upload it, then reference its id in send."""
    storage_name, size, mime = await save_upload(file)
    att = Attachment(
        uploader_id=me.id,
        file_name=(file.filename or "file")[:255],
        mime_type=mime,
        size_bytes=size,
        storage_name=storage_name,
    )
    db.add(att)
    db.commit()
    return attachment_out(att)


@router.get("/attachments/{attachment_id}", response_model=AttachmentOut)
def get_attachment(attachment_id: int, me: User = Depends(get_current_user), db: Session = Depends(get_db)):
    att = db.scalar(select(Attachment).where(Attachment.id == attachment_id))
    if att is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Attachment not found")
    if att.message_id is None:
        if att.uploader_id != me.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Attachment not found")
    else:
        get_membership(db, att.message.conversation_id, me.id)  # type: ignore[union-attr]
    return attachment_out(att)
