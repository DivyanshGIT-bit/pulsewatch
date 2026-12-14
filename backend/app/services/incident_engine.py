from __future__ import annotations

from datetime import datetime, timedelta, timezone
import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models.event_log import EventLog
from app.models.incident import Incident
from app.models.source import Source
from app.schemas.incident import IncidentEvaluateResponse, IncidentRead
from app.services.broadcaster import broadcaster

TRIGGER_ERROR_RATE = "error_rate_exceeded"
TRIGGER_LATENCY = "latency_threshold_exceeded"


def serialize_incident(
    incident: Incident,
    source_name: str | None = None,
) -> IncidentRead:
    """Convert an Incident ORM instance into IncidentRead."""
    return IncidentRead(
        id=incident.id,
        source_id=incident.source_id,
        source_name=source_name,
        status=incident.status,  # type: ignore[arg-type]
        title=incident.title,
        summary=incident.summary,
        trigger_reason=incident.trigger_reason,
        event_count=incident.event_count,
        started_at=incident.started_at,
        resolved_at=incident.resolved_at,
    )


async def _upsert_active_incident(
    db: AsyncSession,
    source: Source,
    trigger_reason: str,
    title: str,
    summary: str,
    earliest_match_at: datetime,
    matching_condition,
    window_match_count: int,
) -> tuple[Incident, bool, bool]:
    """Create or update an active (status != 'resolved') incident for (source_id, trigger_reason)."""
    existing_stmt = (
        select(Incident)
        .where(
            Incident.source_id == source.id,
            Incident.trigger_reason == trigger_reason,
            Incident.status != "resolved",
        )
        .order_by(Incident.started_at.desc())
        .limit(1)
    )
    existing = (await db.execute(existing_stmt)).scalar_one_or_none()

    if existing is None:
        incident = Incident(
            source_id=source.id,
            status="open",
            title=title,
            summary=summary,
            trigger_reason=trigger_reason,
            event_count=window_match_count,
            started_at=earliest_match_at,
        )
        db.add(incident)
        await db.flush()
        return incident, True, False

    since_started_count = int(
        (
            await db.execute(
                select(func.count(EventLog.id)).where(
                    EventLog.source_id == source.id,
                    EventLog.created_at >= existing.started_at,
                    matching_condition,
                )
            )
        ).scalar_one()
    )
    new_count = max(existing.event_count, since_started_count)

    changed = new_count != existing.event_count or existing.summary != summary
    existing.event_count = new_count
    existing.summary = summary
    return existing, False, changed


async def evaluate_incidents(
    db: AsyncSession,
    window_minutes: int | None = None,
) -> IncidentEvaluateResponse:
    """Evaluate rolling-window error & latency thresholds for all sources without auto-resolving."""
    settings = get_settings()
    lookback_minutes = (
        window_minutes if window_minutes is not None else settings.evaluator_window_minutes
    )
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=lookback_minutes)

    sources = list((await db.execute(select(Source).order_by(Source.created_at.asc()))).scalars().all())
    created_count = 0
    updated_count = 0
    touched: list[tuple[Incident, str, str]] = []

    for source in sources:
        error_cond = EventLog.status_code >= 500
        slow_cond = EventLog.latency_ms >= source.latency_threshold_ms

        stats_stmt = select(
            func.count(EventLog.id).label("total_count"),
            func.count(EventLog.id).filter(error_cond).label("error_count"),
            func.count(EventLog.id).filter(slow_cond).label("slow_count"),
            func.min(EventLog.created_at).filter(error_cond).label("first_error_at"),
            func.min(EventLog.created_at).filter(slow_cond).label("first_slow_at"),
            func.coalesce(
                func.percentile_cont(0.95).within_group(EventLog.latency_ms),
                0.0,
            ).label("p95_latency_ms"),
        ).where(
            EventLog.source_id == source.id,
            EventLog.created_at >= cutoff,
        )

        stats = (await db.execute(stats_stmt)).one()
        total_count = int(stats.total_count or 0)
        if total_count == 0:
            continue

        error_count = int(stats.error_count or 0)
        slow_count = int(stats.slow_count or 0)
        p95_latency = float(stats.p95_latency_ms or 0.0)
        error_rate_pct = (error_count / total_count) * 100.0

        if error_count > 0 and error_rate_pct >= source.error_threshold_pct:
            summary = (
                f"5xx error rate reached {error_rate_pct:.1f}% "
                f"({error_count}/{total_count} events in last {lookback_minutes}m, "
                f"threshold {source.error_threshold_pct:.1f}%)."
            )
            incident, created, updated = await _upsert_active_incident(
                db=db,
                source=source,
                trigger_reason=TRIGGER_ERROR_RATE,
                title=f"High 5xx error rate on {source.name}",
                summary=summary,
                earliest_match_at=stats.first_error_at or datetime.now(timezone.utc),
                matching_condition=error_cond,
                window_match_count=error_count,
            )
            if created:
                created_count += 1
                touched.append((incident, source.name, "incident_created"))
            elif updated:
                updated_count += 1
                touched.append((incident, source.name, "incident_updated"))

        if slow_count > 0 and p95_latency >= source.latency_threshold_ms:
            summary = (
                f"p95 latency reached {p95_latency:.0f} ms across {total_count} events "
                f"in last {lookback_minutes}m ({slow_count} slow events >= "
                f"{source.latency_threshold_ms} ms threshold)."
            )
            incident, created, updated = await _upsert_active_incident(
                db=db,
                source=source,
                trigger_reason=TRIGGER_LATENCY,
                title=f"Elevated latency on {source.name}",
                summary=summary,
                earliest_match_at=stats.first_slow_at or datetime.now(timezone.utc),
                matching_condition=slow_cond,
                window_match_count=slow_count,
            )
            if created:
                created_count += 1
                touched.append((incident, source.name, "incident_created"))
            elif updated:
                updated_count += 1
                touched.append((incident, source.name, "incident_updated"))

    await db.commit()

    serialized: list[IncidentRead] = []
    for incident, source_name, event_name in touched:
        await db.refresh(incident)
        item = serialize_incident(incident, source_name=source_name)
        serialized.append(item)
        await broadcaster.publish(event_name, item.model_dump(mode="json"))

    return IncidentEvaluateResponse(
        evaluated_sources=len(sources),
        created_incidents=created_count,
        updated_incidents=updated_count,
        incidents=serialized,
    )


async def fetch_correlated_events(
    db: AsyncSession,
    incident: Incident,
    source: Source | None,
    limit: int = 25,
) -> list[EventLog]:
    """Return recent anomalous events for an incident since started_at."""
    filters = [
        EventLog.source_id == incident.source_id,
        EventLog.created_at >= incident.started_at,
    ]
    if incident.resolved_at is not None:
        filters.append(EventLog.created_at <= incident.resolved_at)

    if incident.trigger_reason == TRIGGER_ERROR_RATE:
        filters.append(EventLog.status_code >= 500)
    elif incident.trigger_reason == TRIGGER_LATENCY and source is not None:
        filters.append(EventLog.latency_ms >= source.latency_threshold_ms)

    stmt = (
        select(EventLog)
        .where(*filters)
        .order_by(EventLog.created_at.desc())
        .limit(limit)
    )
    return list((await db.execute(stmt)).scalars().all())


async def get_source_name_map(
    db: AsyncSession,
    source_ids: list[uuid.UUID],
) -> dict[uuid.UUID, str]:
    """Fetch source names for a batch of source IDs."""
    if not source_ids:
        return {}
    rows = (
        await db.execute(
            select(Source.id, Source.name).where(Source.id.in_(source_ids))
        )
    ).all()
    return {row.id: row.name for row in rows}
