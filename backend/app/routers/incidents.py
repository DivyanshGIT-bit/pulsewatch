from datetime import datetime, timezone
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.incident import Incident
from app.models.source import Source
from app.schemas.event_log import EventRead
from app.schemas.incident import (
    IncidentDetail,
    IncidentEvaluateResponse,
    IncidentListResponse,
    IncidentRead,
    IncidentStatus,
    IncidentUpdate,
)
from app.services.broadcaster import broadcaster
from app.services.incident_engine import (
    evaluate_incidents,
    fetch_correlated_events,
    get_source_name_map,
    serialize_incident,
)

router = APIRouter(prefix="/api/v1/incidents", tags=["incidents"])


@router.get("", response_model=IncidentListResponse)
async def list_incidents(
    source_id: uuid.UUID | None = None,
    incident_status: IncidentStatus | None = Query(default=None, alias="status"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
) -> IncidentListResponse:
    """List incidents with optional source_id and status filtering."""
    filters = []
    if source_id is not None:
        filters.append(Incident.source_id == source_id)
    if incident_status is not None:
        filters.append(Incident.status == incident_status)

    total = int(
        (
            await db.execute(
                select(func.count()).select_from(Incident).where(*filters)
            )
        ).scalar_one()
    )

    incidents = list(
        (
            await db.execute(
                select(Incident)
                .where(*filters)
                .order_by(Incident.started_at.desc())
                .limit(limit)
                .offset(offset)
            )
        )
        .scalars()
        .all()
    )
    name_map = await get_source_name_map(
        db,
        list({inc.source_id for inc in incidents}),
    )

    return IncidentListResponse(
        items=[
            serialize_incident(inc, source_name=name_map.get(inc.source_id))
            for inc in incidents
        ],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.post("/evaluate", response_model=IncidentEvaluateResponse)
async def trigger_incident_evaluation(
    db: AsyncSession = Depends(get_db),
) -> IncidentEvaluateResponse:
    """Manually trigger rolling-window threshold evaluation across all sources."""
    return await evaluate_incidents(db)


@router.get("/{incident_id}", response_model=IncidentDetail)
async def get_incident(
    incident_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> IncidentDetail:
    """Get incident details along with recent correlated anomalous event logs."""
    incident = (
        await db.execute(select(Incident).where(Incident.id == incident_id))
    ).scalar_one_or_none()
    if incident is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Incident not found",
        )

    source = (
        await db.execute(select(Source).where(Source.id == incident.source_id))
    ).scalar_one_or_none()

    correlated = await fetch_correlated_events(db, incident, source)
    base = serialize_incident(
        incident,
        source_name=source.name if source is not None else None,
    )

    return IncidentDetail(
        **base.model_dump(),
        correlated_events=[EventRead.model_validate(evt) for evt in correlated],
    )


@router.patch("/{incident_id}", response_model=IncidentRead)
async def update_incident(
    incident_id: uuid.UUID,
    payload: IncidentUpdate,
    db: AsyncSession = Depends(get_db),
) -> IncidentRead:
    """Update incident triage status (open/acknowledged/resolved) and summary."""
    incident = (
        await db.execute(select(Incident).where(Incident.id == incident_id))
    ).scalar_one_or_none()
    if incident is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Incident not found",
        )

    updates = payload.model_dump(exclude_unset=True)
    if "summary" in updates:
        incident.summary = updates["summary"]

    if "status" in updates and updates["status"] is not None:
        next_status = updates["status"]
        incident.status = next_status
        if next_status == "resolved":
            if incident.resolved_at is None:
                incident.resolved_at = datetime.now(timezone.utc)
        else:
            incident.resolved_at = None

    await db.commit()
    await db.refresh(incident)

    source_name = (
        await db.execute(select(Source.name).where(Source.id == incident.source_id))
    ).scalar_one_or_none()

    serialized = serialize_incident(incident, source_name=source_name)
    await broadcaster.publish("incident_updated", serialized.model_dump(mode="json"))
    return serialized
