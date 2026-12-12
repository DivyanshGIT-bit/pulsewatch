from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.schemas.event_log import EventIngest, EventIngestResponse
from app.services.ingestion import SourceNotFoundError, ingest_event

router = APIRouter(prefix="/api/v1/ingest", tags=["ingest"])


@router.post(
    "/{source_key}",
    response_model=EventIngestResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def ingest_telemetry_event(
    source_key: str,
    payload: EventIngest,
    db: AsyncSession = Depends(get_db),
) -> EventIngestResponse:
    """Ingest a structured API or webhook telemetry event for a source_key."""
    try:
        event = await ingest_event(db, source_key, payload)
    except SourceNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Source with key '{source_key}' not found",
        ) from exc

    return EventIngestResponse(
        id=event.id,
        source_id=event.source_id,
        created_at=event.created_at,
    )
