from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.event_log import EventLog
from app.models.source import Source
from app.schemas.event_log import EventIngest
from app.services.broadcaster import broadcaster


class SourceNotFoundError(Exception):
    """Raised when no source exists for the given source_key."""

    def __init__(self, source_key: str) -> None:
        self.source_key = source_key
        super().__init__(f"Unknown source_key: {source_key}")


async def ingest_event(
    db: AsyncSession,
    source_key: str,
    data: EventIngest,
) -> EventLog:
    """Validate source_key, persist an EventLog row, and broadcast it to SSE subscribers."""
    result = await db.execute(select(Source).where(Source.source_key == source_key))
    source = result.scalar_one_or_none()
    if source is None:
        raise SourceNotFoundError(source_key)

    event = EventLog(
        source_id=source.id,
        method=data.method,
        path=data.path,
        status_code=data.status_code,
        latency_ms=data.latency_ms,
        headers=data.headers,
        payload=data.payload,
        error_message=data.error_message,
    )
    db.add(event)
    await db.commit()
    await db.refresh(event)

    await broadcaster.publish(
        "event_ingested",
        {
            "id": str(event.id),
            "source_id": str(event.source_id),
            "source_name": source.name,
            "method": event.method,
            "path": event.path,
            "status_code": event.status_code,
            "latency_ms": event.latency_ms,
            "error_message": event.error_message,
            "created_at": event.created_at.isoformat(),
        },
    )
    return event
