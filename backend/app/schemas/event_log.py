from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator


class EventIngest(BaseModel):
    """Telemetry payload submitted to /api/v1/ingest/{source_key}."""

    method: str = Field(min_length=1, max_length=16)
    path: str = Field(min_length=1, max_length=2048)
    status_code: int = Field(ge=100, le=599)
    latency_ms: int = Field(ge=0)
    headers: dict[str, Any] = Field(default_factory=dict)
    payload: dict[str, Any] | list[Any] | Any | None = None
    error_message: str | None = None

    @field_validator("method")
    @classmethod
    def normalize_method(cls, v: str) -> str:
        cleaned = v.strip().upper()
        if not cleaned:
            raise ValueError("method must not be blank")
        return cleaned

    @field_validator("path")
    @classmethod
    def validate_path(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("path must not be blank")
        return cleaned


class EventIngestResponse(BaseModel):
    """Response returned upon accepting an ingested telemetry event."""

    id: uuid.UUID
    source_id: uuid.UUID
    status: str = "accepted"
    created_at: datetime


class EventRead(BaseModel):
    """Serialized representation of a stored event log."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    source_id: uuid.UUID
    method: str
    path: str
    status_code: int
    latency_ms: int
    headers: dict[str, Any]
    payload: dict[str, Any] | list[Any] | Any | None
    error_message: str | None
    created_at: datetime


class EventListResponse(BaseModel):
    """Paginated list of event logs."""

    items: list[EventRead]
    total: int
    limit: int
    offset: int


class EventReplayResult(BaseModel):
    """Outcome of replaying a stored event against its source target_url."""

    event_id: uuid.UUID
    target_url: str
    status_code: int | None = None
    latency_ms: int
    response_body_preview: str | None = None
    error_message: str | None = None
    replayed_at: datetime
