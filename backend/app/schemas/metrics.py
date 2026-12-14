from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

MetricsWindow = Literal["15m", "1h", "24h", "7d"]


class SourceMetricsBreakdown(BaseModel):
    """Aggregated telemetry KPIs for a single source within the selected window."""

    source_id: uuid.UUID
    source_name: str
    total_requests: int
    error_count: int
    error_rate_pct: float
    avg_latency_ms: float
    p95_latency_ms: float
    open_incidents: int


class OverviewMetrics(BaseModel):
    """Global and per-source observability KPIs for a time window."""

    window: MetricsWindow
    total_requests: int
    error_rate_pct: float
    avg_latency_ms: float
    p95_latency_ms: float
    open_incidents: int
    per_source: list[SourceMetricsBreakdown] = Field(default_factory=list)


class TimeseriesPoint(BaseModel):
    """Single time-bucketed telemetry metric point."""

    bucket: datetime
    requests: int
    errors: int
    avg_latency_ms: float
    p95_latency_ms: float


class TimeseriesResponse(BaseModel):
    """Time-series response containing ordered metric buckets."""

    window: MetricsWindow
    bucket_size: str
    points: list[TimeseriesPoint] = Field(default_factory=list)
