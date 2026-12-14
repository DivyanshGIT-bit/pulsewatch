# PulseWatch

**PulseWatch** is an API & Webhook Observability and Incident Triage Dashboard built with **FastAPI**, **PostgreSQL**, **SQLAlchemy 2.0 (async)**, and **React + TypeScript + Tailwind CSS**, orchestrated via **Docker Compose**.

---

## Core Capabilities

- **Structured Telemetry Ingestion (`POST /api/v1/ingest/{source_key}`):** Validates registered source keys, persists HTTP method, path, status code, latency (ms), JSONB headers, JSONB payloads, and error details into PostgreSQL (`202 Accepted`).
- **Rolling-Window Incident Detection & Deduplication:** Evaluates a configurable rolling window (default 5 minutes, running every 15 seconds in the FastAPI lifespan and on-demand via `POST /api/v1/incidents/evaluate`) against per-source `error_threshold_pct` and `latency_threshold_ms`. Active incidents (`status != 'resolved'`) are deduplicated by `(source_id, trigger_reason)`, incrementing `event_count` and updating the diagnostic summary instead of creating duplicate alerts.
- **Manual Incident Triage Lifecycle:** Incidents never auto-resolve silently on metric recovery—engineers inspect correlated failing/slow events, edit triage notes, and transition state (`open` → `acknowledged` → `resolved`, or reopen) via `PATCH /api/v1/incidents/{incident_id}`.
- **Latency & Error Analytics (`15m`, `1h`, `24h`, `7d`):** Computes global and per-source request volume, 5xx error rates, average latency, and **PostgreSQL `percentile_cont(0.95)`** p95 latency across `date_bin` time buckets.
- **One-Click Webhook Replay:** Replays any captured event's method, sanitized headers, and JSON payload to the source's configured `target_url` (`POST /api/v1/events/{event_id}/replay`) and displays returned status, latency, and response body preview.
- **Real-Time SSE Stream:** Server-Sent Events endpoint (`GET /api/v1/stream/events`) pushes `event_ingested`, `incident_created`, and `incident_updated` updates live to the dashboard.
- **Async Traffic & Fault-Injection Simulator:** Standalone CLI/Docker simulator (`simulator/`) generating healthy traffic, elevated latency spikes, 5xx error bursts, and mixed workloads.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Backend API** | Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.0 (async + `asyncpg`), Alembic, `httpx` |
| **Database** | PostgreSQL 16 (`UUID` primary keys, `TIMESTAMPTZ`, `JSONB`, `percentile_cont`, `date_bin`) |
| **Frontend UI** | React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons |
| **Simulator** | Python `asyncio` + `httpx.AsyncClient` |
| **Orchestration & CI** | Docker Compose, Pytest (`pytest-asyncio` + `ASGITransport`), GitHub Actions |

---

## Architecture & Data Model

### Repository Layout

```text
pulsewatch/
├── docker-compose.yml              # postgres:16-alpine, backend, frontend, simulator (profile)
├── .env.example                    # Environment configuration template
├── .github/workflows/ci.yml        # Backend pytest, frontend build, simulator compile CI
├── backend/
│   ├── alembic/                    # Migrations (0001_initial_schema.py)
│   ├── app/
│   │   ├── models/                 # SQLAlchemy ORM models (Source, EventLog, Incident)
│   │   ├── schemas/                # Pydantic v2 request/response contracts
│   │   ├── routers/                # health, sources, ingest, events, incidents, metrics, stream
│   │   ├── services/               # ingestion, metrics_service, incident_engine, replay_service, broadcaster
│   │   └── main.py                 # FastAPI app, CORS, background evaluator lifespan
│   └── tests/                      # Isolated PostgreSQL async pytest suite
├── frontend/
│   └── src/
│       ├── api/                    # Typed REST clients (sources, events, metrics, incidents)
│       ├── hooks/                  # useEventStream SSE hook
│       ├── components/             # layout, sources, events, metrics, incidents UI
│       └── pages/                  # DashboardPage, EventsPage, IncidentsPage, SourcesPage
└── simulator/
    ├── main.py                     # Async CLI traffic & fault-injection runner
    └── scenarios.py                # Healthy, latency spike, and 5xx burst generators
```

### PostgreSQL Schema

1. **`sources`**
   - `id` (`UUID` PK), `name`, `source_key` (`UNIQUE` indexed), `target_url`, `error_threshold_pct` (default `5.0`), `latency_threshold_ms` (default `1000`), `created_at` (`TIMESTAMPTZ`).
2. **`event_logs`**
   - `id` (`UUID` PK), `source_id` (`FK -> sources.id ON DELETE CASCADE`), `method`, `path`, `status_code`, `latency_ms`, `headers` (`JSONB`), `payload` (`JSONB`), `error_message`, `created_at` (`TIMESTAMPTZ`).
   - Composite index `idx_event_logs_source_created` on `(source_id, created_at DESC)` and supporting index `idx_event_logs_status_created` on `(status_code, created_at DESC)`.
3. **`incidents`**
   - `id` (`UUID` PK), `source_id` (`FK -> sources.id ON DELETE CASCADE`), `status` (`open` | `acknowledged` | `resolved`), `title`, `summary`, `trigger_reason`, `event_count`, `started_at` (`TIMESTAMPTZ`), `resolved_at` (`TIMESTAMPTZ`).
   - Indexes `idx_incidents_source_status` and `idx_incidents_started_at`.

---

## API Overview

| Method | Route | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Service & PostgreSQL (`SELECT 1`) readiness check |
| `POST` / `GET` | `/api/v1/sources` | Register or list monitored API/webhook sources |
| `GET` / `PATCH` / `DELETE` | `/api/v1/sources/{source_id}` | Inspect, update thresholds/`target_url`, or cascade-delete a source |
| `POST` | `/api/v1/ingest/{source_key}` | Ingest a telemetry event (`202 Accepted`) |
| `GET` | `/api/v1/events` | Filter & paginate event logs (`source_id`, `status_code`, `min_status`, `max_status`, `min_latency_ms`, `search`, `from`, `to`) |
| `GET` | `/api/v1/events/{event_id}` | Inspect full event metadata, JSONB headers, and payload |
| `POST` | `/api/v1/events/{event_id}/replay` | Replay captured event to `source.target_url` |
| `GET` | `/api/v1/metrics/overview` | Global & per-source KPIs (requests, 5xx %, avg & p95 latency, open incidents) |
| `GET` | `/api/v1/metrics/timeseries` | Time-bucketed volume, error count, avg & p95 latency (`15m`, `1h`, `24h`, `7d`) |
| `GET` | `/api/v1/incidents` | Filter & paginate incidents by `source_id` and `status` |
| `GET` / `PATCH` | `/api/v1/incidents/{incident_id}` | Inspect correlated events and update triage status/notes |
| `POST` | `/api/v1/incidents/evaluate` | Manually trigger rolling-window threshold evaluation |
| `GET` | `/api/v1/stream/events` | Server-Sent Events (SSE) live stream |

Interactive OpenAPI docs are available at `http://localhost:8000/docs`.

---

## Quickstart

### Option 1: Docker Compose

1. **Create your environment file:**
   ```bash
   cp .env.example .env
   ```
   *(PowerShell: `Copy-Item .env.example .env`)*

2. **Start PostgreSQL, Backend, and Frontend:**
   ```bash
   docker compose up --build -d
   ```

3. **Apply the database schema migration:**
   ```bash
   docker compose exec backend alembic upgrade head
   ```

4. **Open the dashboard:**
   - Frontend UI: `http://localhost:5173`
   - Backend Swagger UI: `http://localhost:8000/docs`

### Option 2: Local Development

**1. Start PostgreSQL (via Docker or local install on port `5432`):**
```bash
docker compose up -d postgres
```

**2. Backend (`backend/`):**
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -e ".[dev]"
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

**3. Frontend (`frontend/`):**
```bash
cd frontend
npm install --legacy-peer-deps
npm run dev
```

**4. Run Backend Tests (`backend/`):**
`conftest.py` automatically creates and isolates a dedicated `pulsewatch_test` database (without touching `pulsewatch` dev data):
```bash
cd backend
pytest -v
```

---

## Traffic Simulator Usage

The simulator sends concurrent realistic webhook/API events (`healthy`, `latency`, `errors`, or `mixed`). If `--source-key` is omitted, it automatically creates a demo source (`Demo Payment & Order Webhooks`) via `POST /api/v1/sources`.

**Via Python (local):**
```bash
# Mixed workload (70% healthy, 15% latency spikes, 15% 5xx errors)
python simulator/main.py --mode mixed --count 60 --concurrency 10

# Inject a 5xx error burst against an existing source
python simulator/main.py --source-key <YOUR_SOURCE_KEY> --mode errors --count 25 --concurrency 5

# Inject elevated latency spikes (1200ms–2600ms)
python simulator/main.py --source-key <YOUR_SOURCE_KEY> --mode latency --count 30 --concurrency 8
```

**Via Docker Compose (`simulator` profile):**
```bash
docker compose --profile simulator run --rm --build simulator --mode mixed --count 50 --concurrency 10
```
