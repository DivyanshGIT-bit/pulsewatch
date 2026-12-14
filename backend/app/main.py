from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import AsyncSessionLocal
from app.routers import events, health, incidents, ingest, metrics, sources, stream
from app.services.incident_engine import evaluate_incidents

logger = logging.getLogger("pulsewatch")
settings = get_settings()


async def _incident_evaluator_loop(interval_seconds: int) -> None:
    """Periodically evaluate rolling-window incident thresholds in the background."""
    while True:
        try:
            await asyncio.sleep(interval_seconds)
            async with AsyncSessionLocal() as db:
                await evaluate_incidents(db)
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Background incident evaluation failed")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Manage background incident evaluation task across app startup and shutdown."""
    task: asyncio.Task[None] | None = None
    if settings.evaluator_interval_seconds > 0:
        task = asyncio.create_task(
            _incident_evaluator_loop(settings.evaluator_interval_seconds)
        )
    try:
        yield
    finally:
        if task is not None:
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass


app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(sources.router)
app.include_router(ingest.router)
app.include_router(events.router)
app.include_router(metrics.router)
app.include_router(incidents.router)
app.include_router(stream.router)
