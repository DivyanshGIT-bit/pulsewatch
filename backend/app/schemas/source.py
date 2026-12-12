from __future__ import annotations

import secrets
import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


def generate_source_key() -> str:
    """Generate a URL-safe ingestion key."""
    return secrets.token_urlsafe(24)


class SourceCreate(BaseModel):
    """Payload to register a monitored API or webhook source."""

    name: str = Field(min_length=1, max_length=120)
    source_key: str | None = Field(default=None, min_length=1, max_length=64)
    target_url: str | None = Field(default=None, max_length=2048)
    error_threshold_pct: float = Field(default=5.0, ge=0.0, le=100.0)
    latency_threshold_ms: int = Field(default=1000, ge=1)

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("name must not be blank")
        return cleaned

    @field_validator("source_key")
    @classmethod
    def normalize_source_key(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned or None

    def resolved_source_key(self) -> str:
        """Return caller-provided source_key or a freshly generated key."""
        return self.source_key or generate_source_key()


class SourceUpdate(BaseModel):
    """Partial update payload for an existing source."""

    name: str | None = Field(default=None, min_length=1, max_length=120)
    target_url: str | None = Field(default=None, max_length=2048)
    error_threshold_pct: float | None = Field(default=None, ge=0.0, le=100.0)
    latency_threshold_ms: int | None = Field(default=None, ge=1)

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("name must not be blank")
        return cleaned


class SourceRead(BaseModel):
    """Serialized representation of a monitored source."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    source_key: str
    target_url: str | None
    error_threshold_pct: float
    latency_threshold_ms: int
    created_at: datetime
