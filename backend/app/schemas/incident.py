from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.event_log import EventRead

IncidentStatus = Literal["open", "acknowledged", "resolved"]


class IncidentRead(BaseModel):
    """Serialized representation of a detected incident."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    source_id: uuid.UUID
    source_name: str | None = None
    status: IncidentStatus
    title: str
    summary: str | None
    trigger_reason: str
    event_count: int
    started_at: datetime
    resolved_at: datetime | None


class IncidentUpdate(BaseModel):
    """Manual triage update payload for an incident."""

    status: IncidentStatus | None = None
    summary: str | None = None


class IncidentDetail(IncidentRead):
    """Incident details including correlated anomalous events."""

    correlated_events: list[EventRead] = Field(default_factory=list)


class IncidentListResponse(BaseModel):
    """Paginated list of incidents."""

    items: list[IncidentRead]
    total: int
    limit: int
    offset: int


class IncidentEvaluateResponse(BaseModel):
    """Summary returned when evaluating rolling thresholds across sources."""

    evaluated_sources: int
    created_incidents: int
    updated_incidents: int
    incidents: list[IncidentRead]
