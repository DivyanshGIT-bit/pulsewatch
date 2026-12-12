import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.source import Source
from app.schemas.source import SourceCreate, SourceRead, SourceUpdate

router = APIRouter(prefix="/api/v1/sources", tags=["sources"])


async def _get_source_or_404(db: AsyncSession, source_id: uuid.UUID) -> Source:
    result = await db.execute(select(Source).where(Source.id == source_id))
    source = result.scalar_one_or_none()
    if source is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Source not found",
        )
    return source


@router.post("", response_model=SourceRead, status_code=status.HTTP_201_CREATED)
async def create_source(
    payload: SourceCreate,
    db: AsyncSession = Depends(get_db),
) -> Source:
    """Register a new monitored API or webhook source."""
    source = Source(
        name=payload.name,
        source_key=payload.resolved_source_key(),
        target_url=payload.target_url,
        error_threshold_pct=payload.error_threshold_pct,
        latency_threshold_ms=payload.latency_threshold_ms,
    )
    db.add(source)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A source with this source_key already exists",
        ) from exc

    await db.refresh(source)
    return source


@router.get("", response_model=list[SourceRead])
async def list_sources(db: AsyncSession = Depends(get_db)) -> list[Source]:
    """List all registered sources ordered newest first."""
    result = await db.execute(select(Source).order_by(Source.created_at.desc()))
    return list(result.scalars().all())


@router.get("/{source_id}", response_model=SourceRead)
async def get_source(
    source_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> Source:
    """Get details for a single source."""
    return await _get_source_or_404(db, source_id)


@router.patch("/{source_id}", response_model=SourceRead)
async def update_source(
    source_id: uuid.UUID,
    payload: SourceUpdate,
    db: AsyncSession = Depends(get_db),
) -> Source:
    """Update source configuration and alerting thresholds."""
    source = await _get_source_or_404(db, source_id)

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(source, field, value)

    await db.commit()
    await db.refresh(source)
    return source


@router.delete("/{source_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_source(
    source_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> None:
    """Delete a source and cascade its event logs and incidents."""
    source = await _get_source_or_404(db, source_id)
    await db.delete(source)
    await db.commit()
