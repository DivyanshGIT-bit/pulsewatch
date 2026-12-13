from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator
import os
from pathlib import Path
import re

import httpx
from httpx import ASGITransport
import pytest
from sqlalchemy import text
from sqlalchemy.engine import URL, make_url
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.pool import NullPool

from app.config import get_settings
from app.database import Base, get_db
import app.models  # noqa: F401
from app.main import app as fastapi_app


def _resolve_test_database_url() -> tuple[URL, URL]:
    """Return (base_db_url, test_db_url), adapting Docker host 'postgres' to localhost on host."""
    explicit = os.environ.get("TEST_DATABASE_URL")
    if explicit:
        test_url = make_url(explicit)
        return test_url, test_url

    base_url = make_url(get_settings().database_url)
    if base_url.host == "postgres" and not Path("/.dockerenv").exists():
        pg_port = int(os.environ.get("POSTGRES_PORT", str(base_url.port or 5432)))
        base_url = base_url.set(host="localhost", port=pg_port)

    base_db = base_url.database or "pulsewatch"
    test_db = base_db if base_db.endswith("_test") else f"{base_db}_test"
    return base_url, base_url.set(database=test_db)


BASE_DATABASE_URL, TEST_DATABASE_URL = _resolve_test_database_url()
_USING_SCHEMA_ISOLATION = False
_TEST_SCHEMA = "pulsewatch_test"


async def _try_create_test_database(db_name: str) -> bool:
    """Create the dedicated test database if missing; return False if DB creation is disallowed."""
    candidate_admin_dbs = []
    if BASE_DATABASE_URL.database:
        candidate_admin_dbs.append(BASE_DATABASE_URL.database)
    if "postgres" not in candidate_admin_dbs:
        candidate_admin_dbs.append("postgres")

    for admin_db in candidate_admin_dbs:
        admin_url = TEST_DATABASE_URL.set(database=admin_db)
        admin_engine = create_async_engine(
            admin_url,
            isolation_level="AUTOCOMMIT",
            poolclass=NullPool,
        )
        try:
            async with admin_engine.connect() as conn:
                exists = await conn.scalar(
                    text("SELECT 1 FROM pg_database WHERE datname = :name"),
                    {"name": db_name},
                )
                if not exists:
                    await conn.execute(text(f'CREATE DATABASE "{db_name}"'))
                return True
        except SQLAlchemyError:
            continue
        finally:
            await admin_engine.dispose()

    return False


def _make_test_engine():
    if _USING_SCHEMA_ISOLATION:
        return create_async_engine(
            BASE_DATABASE_URL,
            poolclass=NullPool,
            connect_args={"server_settings": {"search_path": _TEST_SCHEMA}},
        )
    return create_async_engine(TEST_DATABASE_URL, poolclass=NullPool)


async def _ensure_and_reset_test_db() -> None:
    global _USING_SCHEMA_ISOLATION

    db_name = TEST_DATABASE_URL.database or "pulsewatch_test"
    if not re.fullmatch(r"[A-Za-z0-9_]+", db_name):
        raise ValueError(f"Unsafe test database name: {db_name!r}")

    created_db = await _try_create_test_database(db_name)
    if not created_db:
        _USING_SCHEMA_ISOLATION = True
        bootstrap_engine = create_async_engine(BASE_DATABASE_URL, poolclass=NullPool)
        try:
            async with bootstrap_engine.begin() as conn:
                await conn.execute(text(f'CREATE SCHEMA IF NOT EXISTS "{_TEST_SCHEMA}"'))
        finally:
            await bootstrap_engine.dispose()

    test_engine = _make_test_engine()
    try:
        async with test_engine.begin() as conn:
            await conn.run_sync(Base.metadata.drop_all)
            await conn.run_sync(Base.metadata.create_all)
    finally:
        await test_engine.dispose()


@pytest.fixture(scope="session", autouse=True)
def _prepare_test_database() -> None:
    """Ensure isolated test database/schema exists with fresh tables once per session."""
    asyncio.run(_ensure_and_reset_test_db())


@pytest.fixture
async def db_session() -> AsyncGenerator[AsyncSession, None]:
    """Provide an isolated async session and truncate tables after each test."""
    engine = _make_test_engine()
    session_factory = async_sessionmaker(
        bind=engine,
        class_=AsyncSession,
        expire_on_commit=False,
        autoflush=False,
    )
    try:
        async with session_factory() as session:
            yield session
    finally:
        async with engine.begin() as conn:
            await conn.execute(
                text("TRUNCATE TABLE event_logs, incidents, sources RESTART IDENTITY CASCADE")
            )
        await engine.dispose()


@pytest.fixture
async def client(db_session: AsyncSession) -> AsyncGenerator[httpx.AsyncClient, None]:
    """Async HTTPX test client wired to FastAPI with the isolated test DB."""
    engine = _make_test_engine()
    session_factory = async_sessionmaker(
        bind=engine,
        class_=AsyncSession,
        expire_on_commit=False,
        autoflush=False,
    )

    async def _override_get_db() -> AsyncGenerator[AsyncSession, None]:
        async with session_factory() as session:
            yield session

    fastapi_app.dependency_overrides[get_db] = _override_get_db
    try:
        transport = ASGITransport(app=fastapi_app)
        async with httpx.AsyncClient(
            transport=transport,
            base_url="http://testserver",
        ) as async_client:
            yield async_client
    finally:
        fastapi_app.dependency_overrides.clear()
        await engine.dispose()
