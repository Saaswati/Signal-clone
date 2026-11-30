"""In-memory registry of live WebSocket connections.

A user may have several sockets open (two tabs, phone + laptop), so we keep
a set per user. "Online" simply means "has at least one open socket".

This lives in process memory, which is correct for a single server process.
Scaling horizontally would need a shared pub/sub (e.g. Redis) behind the same
`send_to_users` interface.
"""
import asyncio
import logging
from collections import defaultdict
from collections.abc import Iterable

from fastapi import WebSocket

log = logging.getLogger(__name__)


class ConnectionManager:
    def __init__(self) -> None:
        self._sockets: dict[int, set[WebSocket]] = defaultdict(set)
        self._lock = asyncio.Lock()

    async def connect(self, user_id: int, ws: WebSocket) -> bool:
        """Register a socket. Returns True if the user just came online."""
        async with self._lock:
            first = not self._sockets[user_id]
            self._sockets[user_id].add(ws)
            return first

    async def disconnect(self, user_id: int, ws: WebSocket) -> bool:
        """Unregister a socket. Returns True if the user just went offline."""
        async with self._lock:
            sockets = self._sockets.get(user_id)
            if not sockets:
                return False
            sockets.discard(ws)
            if not sockets:
                del self._sockets[user_id]
                return True
            return False

    def is_online(self, user_id: int) -> bool:
        return bool(self._sockets.get(user_id))

    def online_user_ids(self) -> set[int]:
        return set(self._sockets.keys())

    async def send_to_users(self, user_ids: Iterable[int], event: dict) -> None:
        """Fan an event out to every socket of every listed user."""
        targets = [ws for uid in set(user_ids) for ws in list(self._sockets.get(uid, ()))]
        if not targets:
            return
        results = await asyncio.gather(
            *(ws.send_json(event) for ws in targets), return_exceptions=True
        )
        for result in results:
            if isinstance(result, Exception):
                # Dead sockets are cleaned up by their own receive loop.
                log.debug("websocket send failed: %s", result)

    async def send_many(self, events: list[tuple[Iterable[int], dict]]) -> None:
        for user_ids, event in events:
            await self.send_to_users(user_ids, event)


manager = ConnectionManager()
