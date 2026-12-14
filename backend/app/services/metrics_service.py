from __future__ import annotations

from datetime import datetime, timedelta, timezone
import uuid

from sqlalchemy import and_, func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.event_log import EventLog
from app.models.incident import Incident
from app.models.source import Source
from app.schemas.metrics import (
    MetricsWindow,
    OverviewMetrics,
    SourceMetricsBreakdown,
    TimeseriesPoint,
    TimeseriesResponse,
)

_WINDOW_DELTAS: dict[MetricsWindow, timedelta] = {
    "15m": timedelta(minutes=15),
    "1h": timedelta(hours=1),
    "24h": timedelta(hours=24),
    "7d": timedelta(days=7),
}

_DEFAULT_BUCKETS: dict[MetricsWindow, str] = {
    "15m": "1m",
    "1h": "5m",
    "24h": "1h",
    "7d": "6h",
}

_BUCKET_PG_INTERVALS: dict[str, str] = {
    "1m": "1 minute",
    "5m": "5 minutes",
    "15m": "15 minutes",
    "1h": "1 hour",
    "6h": "6 hours",
    "1d": "1 day",
}


def resolve_bucket_interval(window: MetricsWindow, bucket: str | None) -> tuple[str, str]:
    """Validate requested bucket or fall back to window default; return (key, pg_interval)."""
    key = bucket if bucket in _BUCKET_PG_INTERVALS else _DEFAULT_BUCKETS[window]
    return key, _BUCKET_PG_INTERVALS[key]


async def get_overview_metrics(
    db: AsyncSession,
    window: MetricsWindow = "1h",
    source_id: uuid.UUID | None = None,
) -> OverviewMetrics:
    """Compute global and per-source telemetry KPIs using PostgreSQL percentile_cont(0.95)."""
    cutoff = datetime.now(timezone.utc) - _WINDOW_DELTAS[window]

    event_filters = [EventLog.created_at >= cutoff]
    if source_id is not None:
        event_filters.append(EventLog.source_id == source_id)

    global_stmt = select(
        func.count(EventLog.id).label("total_requests"),
        func.count(EventLog.id).filter(EventLog.status_code >= 500).label("error_count"),
        func.coalesce(func.avg(EventLog.latency_ms), 0.0).label("avg_latency_ms"),
        func.coalesce(
            func.percentile_cont(0.95).within_group(EventLog.latency_ms),
            0.0,
        ).label("p95_latency_ms"),
    ).where(*event_filters)

    global_row = (await db.execute(global_stmt)).one()
    total_requests = int(global_row.total_requests or 0)
    error_count = int(global_row.error_count or 0)
    error_rate_pct = (
        round((error_count / total_requests) * 100.0, 2) if total_requests > 0 else 0.0
    )

    incident_filters = [Incident.status == "open"]
    if source_id is not None:
        incident_filters.append(Incident.source_id == source_id)

    open_incidents_total = int(
        (
            await db.execute(
                select(func.count(Incident.id)).where(*incident_filters)
            )
        ).scalar_one()
    )

    open_inc_subq = (
        select(
            Incident.source_id.label("source_id"),
            func.count(Incident.id).label("open_incidents"),
        )
        .where(Incident.status == "open")
        .group_by(Incident.source_id)
        .subquery()
    )

    per_source_stmt = (
        select(
            Source.id.label("source_id"),
            Source.name.label("source_name"),
            func.count(EventLog.id).label("total_requests"),
            func.count(EventLog.id)
            .filter(EventLog.status_code >= 500)
            .label("error_count"),
            func.coalesce(func.avg(EventLog.latency_ms), 0.0).label("avg_latency_ms"),
            func.coalesce(
                func.percentile_cont(0.95).within_group(EventLog.latency_ms),
                0.0,
            ).label("p95_latency_ms"),
            func.coalesce(open_inc_subq.c.open_incidents, 0).label("open_incidents"),
        )
        .outerjoin(
            EventLog,
            and_(EventLog.source_id == Source.id, EventLog.created_at >= cutoff),
        )
        .outerjoin(open_inc_subq, open_inc_subq.c.source_id == Source.id)
    )
    if source_id is not None:
        per_source_stmt = per_source_stmt.where(Source.id == source_id)

    per_source_stmt = per_source_stmt.group_by(
        Source.id,
        Source.name,
        open_inc_subq.c.open_incidents,
    ).order_by(func.count(EventLog.id).desc(), Source.name.asc())

    per_source_rows = (await db.execute(per_source_stmt)).all()
    per_source: list[SourceMetricsBreakdown] = []
    for row in per_source_rows:
        src_total = int(row.total_requests or 0)
        src_errors = int(row.error_count or 0)
        src_error_pct = (
            round((src_errors / src_total) * 100.0, 2) if src_total > 0 else 0.0
        )
        per_source.append(
            SourceMetricsBreakdown(
                source_id=row.source_id,
                source_name=row.source_name,
                total_requests=src_total,
                error_count=src_errors,
                error_rate_pct=src_error_pct,
                avg_latency_ms=round(float(row.avg_latency_ms or 0.0), 2),
                p95_latency_ms=round(float(row.p95_latency_ms or 0.0), 2),
                open_incidents=int(row.open_incidents or 0),
            )
        )

    return OverviewMetrics(
        window=window,
        total_requests=total_requests,
        error_rate_pct=error_rate_pct,
        avg_latency_ms=round(float(global_row.avg_latency_ms or 0.0), 2),
        p95_latency_ms=round(float(global_row.p95_latency_ms or 0.0), 2),
        open_incidents=open_incidents_total,
        per_source=per_source,
    )


async def get_timeseries_metrics(
    db: AsyncSession,
    window: MetricsWindow = "1h",
    source_id: uuid.UUID | None = None,
    bucket: str | None = None,
) -> TimeseriesResponse:
    """Compute time-bucketed request volume, error counts, avg and p95 latency."""
    cutoff = datetime.now(timezone.utc) - _WINDOW_DELTAS[window]
    bucket_key, pg_interval = resolve_bucket_interval(window, bucket)

    bucket_expr = func.date_bin(
        text(f"INTERVAL '{pg_interval}'"),
        EventLog.created_at,
        text("TIMESTAMPTZ '1970-01-01 00:00:00+00'"),
    ).label("bucket")

    filters = [EventLog.created_at >= cutoff]
    if source_id is not None:
        filters.append(EventLog.source_id == source_id)

    stmt = (
        select(
            bucket_expr,
            func.count(EventLog.id).label("requests"),
            func.count(EventLog.id).filter(EventLog.status_code >= 500).label("errors"),
            func.coalesce(func.avg(EventLog.latency_ms), 0.0).label("avg_latency_ms"),
            func.coalesce(
                func.percentile_cont(0.95).within_group(EventLog.latency_ms),
                0.0,
            ).label("p95_latency_ms"),
        )
        .where(*filters)
        .group_by(bucket_expr)
        .order_by(bucket_expr.asc())
    )

    rows = (await db.execute(stmt)).all()
    points = [
        TimeseriesPoint(
            bucket=row.bucket,
            requests=int(row.requests or 0),
            errors=int(row.errors or 0),
            avg_latency_ms=round(float(row.avg_latency_ms or 0.0), 2),
            p95_latency_ms=round(float(row.p95_latency_ms or 0.0), 2),
        )
        for row in rows
    ]

    return TimeseriesResponse(
        window=window,
        bucket_size=bucket_key,
        points=points,
    )
