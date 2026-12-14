from __future__ import annotations

from datetime import datetime, timezone
import time
import uuid

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.event_log import EventLog
from app.models.source import Source
from app.schemas.event_log import EventReplayResult

_HOP_BY_HOP_HEADERS = frozenset(
    {
        "host",
        "content-length",
        "connection",
        "keep-alive",
        "transfer-encoding",
        "te",
        "trailer",
        "upgrade",
        "proxy-authorization",
        "proxy-authenticate",
    }
)


class EventNotFoundError(Exception):
    """Raised when the requested event does not exist."""


class ReplayTargetMissingError(Exception):
    """Raised when the event's source does not have a configured target_url."""


def _sanitize_headers(raw_headers: dict | None) -> dict[str, str]:
    if not raw_headers:
        return {}
    clean: dict[str, str] = {}
    for key, value in raw_headers.items():
        if not isinstance(key, str) or value is None:
            continue
        if key.lower() in _HOP_BY_HOP_HEADERS:
            continue
        clean[key] = str(value)
    return clean


async def replay_event(db: AsyncSession, event_id: uuid.UUID) -> EventReplayResult:
    """Replay a captured event's method, safe headers, and payload to its source target_url."""
    row = (
        await db.execute(
            select(EventLog, Source)
            .join(Source, EventLog.source_id == Source.id)
            .where(EventLog.id == event_id)
        )
    ).one_or_none()

    if row is None:
        raise EventNotFoundError(f"Event {event_id} not found")

    event, source = row
    if not source.target_url:
        raise ReplayTargetMissingError(
            f"Source '{source.name}' does not have a target_url configured"
        )

    headers = _sanitize_headers(event.headers)
    method = event.method.upper()
    request_kwargs: dict = {"headers": headers}
    if event.payload is not None and method not in {"GET", "HEAD"}:
        request_kwargs["json"] = event.payload

    started = time.perf_counter()
    replayed_at = datetime.now(timezone.utc)
    status_code: int | None = None
    response_preview: str | None = None
    error_message: str | None = None

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.request(method, source.target_url, **request_kwargs)
        status_code = response.status_code
        text = response.text or ""
        response_preview = text[:1000] if text else None
        if status_code >= 400:
            error_message = f"Target responded with HTTP {status_code}"
    except httpx.HTTPError as exc:
        error_message = str(exc)

    latency_ms = max(0, int((time.perf_counter() - started) * 1000))

    return EventReplayResult(
        event_id=event.id,
        target_url=source.target_url,
        status_code=status_code,
        latency_ms=latency_ms,
        response_body_preview=response_preview,
        error_message=error_message,
        replayed_at=replayed_at,
    )
