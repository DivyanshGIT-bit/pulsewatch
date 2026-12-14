from datetime import datetime
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.event_log import EventLog
from app.schemas.event_log import EventListResponse, EventRead, EventReplayResult
from app.services.replay_service import (
    EventNotFoundError,
    ReplayTargetMissingError,
    replay_event,
)

router = APIRouter(prefix="/api/v1/events", tags=["events"])


@router.get("", response_model=EventListResponse)
async def list_events(
    source_id: uuid.UUID | None = None,
    status_code: int | None = Query(default=None, ge=100, le=599),
    min_status: int | None = Query(default=None, ge=100, le=599),
    max_status: int | None = Query(default=None, ge=100, le=599),
    min_latency_ms: int | None = Query(default=None, ge=0),
    search: str | None = None,
    from_ts: datetime | None = Query(default=None, alias="from"),
    to_ts: datetime | None = Query(default=None, alias="to"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
) -> EventListResponse:
    """Query paginated event logs with optional status, latency, time, and text filters."""
    filters = []

    if source_id is not None:
        filters.append(EventLog.source_id == source_id)
    if status_code is not None:
        filters.append(EventLog.status_code == status_code)
    if min_status is not None:
        filters.append(EventLog.status_code >= min_status)
    if max_status is not None:
        filters.append(EventLog.status_code <= max_status)
    if min_latency_ms is not None:
        filters.append(EventLog.latency_ms >= min_latency_ms)
    if from_ts is not None:
        filters.append(EventLog.created_at >= from_ts)
    if to_ts is not None:
        filters.append(EventLog.created_at <= to_ts)
    if search is not None and search.strip():
        escaped = (
            search.strip()
            .replace("\\", "\\\\")
            .replace("%", "\\%")
            .replace("_", "\\_")
        )
        pattern = f"%{escaped}%"
        filters.append(
            or_(
                EventLog.path.ilike(pattern, escape="\\"),
                EventLog.error_message.ilike(pattern, escape="\\"),
            )
        )

    total_stmt = select(func.count()).select_from(EventLog).where(*filters)
    total = int((await db.execute(total_stmt)).scalar_one())

    items_stmt = (
        select(EventLog)
        .where(*filters)
        .order_by(EventLog.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    items = list((await db.execute(items_stmt)).scalars().all())

    return EventListResponse(
        items=items,
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{event_id}", response_model=EventRead)
async def get_event(
    event_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> EventLog:
    """Inspect a single event log including JSONB headers and payload."""
    result = await db.execute(select(EventLog).where(EventLog.id == event_id))
    event = result.scalar_one_or_none()
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Event not found",
        )
    return event


@router.post("/{event_id}/replay", response_model=EventReplayResult)
async def replay_event_endpoint(
    event_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> EventReplayResult:
    """Replay a captured event against its source's configured target_url."""
    try:
        return await replay_event(db, event_id)
    except EventNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except ReplayTargetMissingError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
