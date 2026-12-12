from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.event_log import EventLog
from app.models.source import Source
from app.schemas.event_log import EventIngest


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
    """Validate source_key, persist an EventLog row, and return the created record."""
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
    return event
