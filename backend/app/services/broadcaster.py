from __future__ import annotations

import asyncio
import json
from typing import Any


class EventBroadcaster:
    """In-memory pub/sub manager pushing real-time SSE updates to connected clients."""

    def __init__(self, max_queue_size: int = 200) -> None:
        self._subscribers: set[asyncio.Queue[str]] = set()
        self._max_queue_size = max_queue_size

    def subscribe(self) -> asyncio.Queue[str]:
        """Register a new subscriber queue."""
        queue: asyncio.Queue[str] = asyncio.Queue(maxsize=self._max_queue_size)
        self._subscribers.add(queue)
        return queue

    def unsubscribe(self, queue: asyncio.Queue[str]) -> None:
        """Remove a subscriber queue on disconnect."""
        self._subscribers.discard(queue)

    async def publish(self, event_type: str, data: dict[str, Any]) -> None:
        """Broadcast a formatted SSE frame to all active subscribers."""
        if not self._subscribers:
            return

        payload = json.dumps(data, default=str)
        frame = f"event: {event_type}\ndata: {payload}\n\n"

        for queue in list(self._subscribers):
            if queue.full():
                try:
                    queue.get_nowait()
                except asyncio.QueueEmpty:
                    pass
            try:
                queue.put_nowait(frame)
            except asyncio.QueueFull:
                pass


broadcaster = EventBroadcaster()
