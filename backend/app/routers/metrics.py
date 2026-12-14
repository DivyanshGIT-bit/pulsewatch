import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.schemas.metrics import MetricsWindow, OverviewMetrics, TimeseriesResponse
from app.services.metrics_service import get_overview_metrics, get_timeseries_metrics

router = APIRouter(prefix="/api/v1/metrics", tags=["metrics"])


@router.get("/overview", response_model=OverviewMetrics)
async def metrics_overview(
    window: MetricsWindow = Query(default="1h"),
    source_id: uuid.UUID | None = None,
    db: AsyncSession = Depends(get_db),
) -> OverviewMetrics:
    """Return global and per-source telemetry KPIs for the selected time window."""
    return await get_overview_metrics(db, window=window, source_id=source_id)


@router.get("/timeseries", response_model=TimeseriesResponse)
async def metrics_timeseries(
    window: MetricsWindow = Query(default="1h"),
    source_id: uuid.UUID | None = None,
    bucket: str | None = Query(default=None, pattern="^(1m|5m|15m|1h|6h|1d)$"),
    db: AsyncSession = Depends(get_db),
) -> TimeseriesResponse:
    """Return time-bucketed request, error, and latency percentiles."""
    return await get_timeseries_metrics(
        db,
        window=window,
        source_id=source_id,
        bucket=bucket,
    )
