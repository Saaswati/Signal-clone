"""The realtime channel.

One socket per browser tab: `GET /ws?token=<bearer token>` (browsers cannot
set Authorization headers on WebSocket requests, hence the query param).

Server -> client events
  message.new, message.status, message.reactions, message.deleted,
  message.expired, conversation.changed, conversation.removed,
  conversation.read, typing, presence, user.updated, pong

Client -> server events
  {"type": "typing", "conversation_id": 1, "is_typing": true}
  {"type": "delivered", "message_ids": [10, 11]}   # device ack -> double check
  {"type": "ping"}

Sending messages goes over REST (POST) instead of the socket: it gets a
proper HTTP status for errors and retries, and the socket stays a pure
notification channel.
"""
import logging
from datetime import timezone

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, status
from sqlalchemy import select
from starlette.concurrency import run_in_threadpool

from ..database import SessionLocal
from ..models import ConversationMember, User, utcnow
from ..services.conversations import related_user_ids
from ..services.messages import mark_delivered, member_ids
from ..services.realtime import manager
from ..services.security import user_from_token

router = APIRouter()
log = logging.getLogger(__name__)


def _authenticate(token: str) -> int | None:
    with SessionLocal() as db:
        user = user_from_token(db, token)
        return user.id if user else None


def _deliver(user_id: int, message_ids: list[int] | None):
    with SessionLocal() as db:
        user = db.get(User, user_id)
        return mark_delivered(db, user, message_ids) if user else []


def _presence_event(user_id: int, online: bool):
    """Update last_seen and build the presence fan-out."""
    with SessionLocal() as db:
        user = db.get(User, user_id)
        if user is None:
            return None
        user.last_seen_at = utcnow()
        db.commit()
        seen = user.last_seen_at.replace(tzinfo=timezone.utc).isoformat().replace("+00:00", "Z")
        return (
            related_user_ids(db, user_id),
            {"type": "presence", "user_id": user_id, "is_online": online, "last_seen_at": seen},
        )


def _typing_targets(user_id: int, conversation_id: int) -> list[int] | None:
    with SessionLocal() as db:
        is_member = db.scalar(
            select(ConversationMember.id).where(
                ConversationMember.conversation_id == conversation_id,
                ConversationMember.user_id == user_id,
            )
        )
        if not is_member:
            return None
        return [uid for uid in member_ids(db, conversation_id) if uid != user_id]


def _typing_enabled(user_id: int) -> bool:
    with SessionLocal() as db:
        user = db.get(User, user_id)
        return bool(user and user.typing_indicators_enabled)


@router.websocket("/ws")
async def websocket_endpoint(ws: WebSocket, token: str = ""):
    user_id = await run_in_threadpool(_authenticate, token)
    if user_id is None:
        await ws.close(code=status.WS_1008_POLICY_VIOLATION)
        return
    await ws.accept()

    if await manager.connect(user_id, ws):
        presence = await run_in_threadpool(_presence_event, user_id, True)
        if presence:
            await manager.send_to_users(*presence)
    # Anything sent while we were offline is now on this device.
    await manager.send_many(await run_in_threadpool(_deliver, user_id, None))

    try:
        while True:
            data = await ws.receive_json()
            kind = data.get("type")
            if kind == "ping":
                await ws.send_json({"type": "pong"})
            elif kind == "delivered":
                ids = [int(i) for i in data.get("message_ids", [])][:500]
                await manager.send_many(await run_in_threadpool(_deliver, user_id, ids))
            elif kind == "typing":
                conv_id = int(data.get("conversation_id", 0))
                # Privacy: users who turned typing indicators off never send them.
                if not await run_in_threadpool(_typing_enabled, user_id):
                    continue
                targets = await run_in_threadpool(_typing_targets, user_id, conv_id)
                if targets:
                    await manager.send_to_users(
                        targets,
                        {
                            "type": "typing",
                            "conversation_id": conv_id,
                            "user_id": user_id,
                            "is_typing": bool(data.get("is_typing")),
                        },
                    )
    except WebSocketDisconnect:
        pass
    except Exception:  # malformed frames etc. — drop this socket only
        log.exception("websocket error for user %s", user_id)
    finally:
        if await manager.disconnect(user_id, ws):
            presence = await run_in_threadpool(_presence_event, user_id, False)
            if presence:
                await manager.send_to_users(*presence)
