import json
import uuid
from unittest.mock import AsyncMock, MagicMock

import httpx
import pytest

from app.services.broadcaster import broadcaster


async def _create_source(
    client: httpx.AsyncClient,
    name: str,
    *,
    target_url: str | None = "https://hooks.example.com/receive",
    error_threshold_pct: float = 5.0,
    latency_threshold_ms: int = 1000,
) -> dict:
    resp = await client.post(
        "/api/v1/sources",
        json={
            "name": name,
            "target_url": target_url,
            "error_threshold_pct": error_threshold_pct,
            "latency_threshold_ms": latency_threshold_ms,
        },
    )
    assert resp.status_code == 201
    return resp.json()


async def _ingest(
    client: httpx.AsyncClient,
    source_key: str,
    *,
    method: str = "POST",
    path: str = "/webhooks/test",
    status_code: int = 200,
    latency_ms: int = 120,
    headers: dict | None = None,
    payload: dict | None = None,
    error_message: str | None = None,
) -> dict:
    resp = await client.post(
        f"/api/v1/ingest/{source_key}",
        json={
            "method": method,
            "path": path,
            "status_code": status_code,
            "latency_ms": latency_ms,
            "headers": headers or {"x-request-id": "req-1"},
            "payload": payload if payload is not None else {"ok": status_code < 400},
            "error_message": error_message,
        },
    )
    assert resp.status_code == 202
    return resp.json()


async def test_incident_creation_deduplication_and_no_auto_resolve(
    client: httpx.AsyncClient,
) -> None:
    source = await _create_source(
        client,
        "Payments API",
        error_threshold_pct=10.0,
        latency_threshold_ms=500,
    )
    key = source["source_key"]

    # Seed 2 healthy + 2 failing events (50% error rate >= 10%)
    await _ingest(client, key, status_code=200, latency_ms=100)
    await _ingest(client, key, status_code=200, latency_ms=110)
    await _ingest(
        client,
        key,
        status_code=502,
        latency_ms=220,
        error_message="Bad Gateway",
    )
    await _ingest(
        client,
        key,
        status_code=503,
        latency_ms=260,
        error_message="Upstream Unavailable",
    )

    eval_1 = await client.post("/api/v1/incidents/evaluate")
    assert eval_1.status_code == 200
    eval_1_data = eval_1.json()
    assert eval_1_data["created_incidents"] == 1
    assert eval_1_data["updated_incidents"] == 0
    incident = eval_1_data["incidents"][0]
    assert incident["trigger_reason"] == "error_rate_exceeded"
    assert incident["status"] == "open"
    assert incident["event_count"] == 2

    # Repeated spike on the same active incident should deduplicate & increment event_count
    await _ingest(
        client,
        key,
        status_code=500,
        latency_ms=180,
        error_message="Database deadlock",
    )
    eval_2 = await client.post("/api/v1/incidents/evaluate")
    assert eval_2.status_code == 200
    eval_2_data = eval_2.json()
    assert eval_2_data["created_incidents"] == 0
    assert eval_2_data["updated_incidents"] == 1
    assert eval_2_data["incidents"][0]["id"] == incident["id"]
    assert eval_2_data["incidents"][0]["event_count"] == 3

    # Verify only 1 active incident exists
    list_resp = await client.get("/api/v1/incidents", params={"source_id": source["id"]})
    assert list_resp.status_code == 200
    assert list_resp.json()["total"] == 1

    # Flooding healthy events (3 errors out of 35 = 8.57% < 10%) must NOT auto-resolve
    for _ in range(32):
        await _ingest(client, key, status_code=200, latency_ms=90)

    eval_3 = await client.post("/api/v1/incidents/evaluate")
    assert eval_3.status_code == 200
    detail = await client.get(f"/api/v1/incidents/{incident['id']}")
    assert detail.status_code == 200
    assert detail.json()["status"] == "open"
    assert detail.json()["resolved_at"] is None


async def test_latency_incident_and_manual_triage_lifecycle(
    client: httpx.AsyncClient,
) -> None:
    source = await _create_source(
        client,
        "Checkout Service",
        error_threshold_pct=10.0,
        latency_threshold_ms=800,
    )
    key = source["source_key"]

    await _ingest(client, key, status_code=200, latency_ms=150)
    await _ingest(client, key, status_code=200, latency_ms=1450)
    await _ingest(client, key, status_code=200, latency_ms=1900)

    eval_resp = await client.post("/api/v1/incidents/evaluate")
    assert eval_resp.status_code == 200
    created = eval_resp.json()["incidents"]
    assert len(created) == 1
    inc = created[0]
    assert inc["trigger_reason"] == "latency_threshold_exceeded"
    assert inc["event_count"] == 2

    # Inspect correlated events on GET /api/v1/incidents/{id}
    detail_resp = await client.get(f"/api/v1/incidents/{inc['id']}")
    assert detail_resp.status_code == 200
    detail = detail_resp.json()
    assert detail["source_name"] == "Checkout Service"
    assert len(detail["correlated_events"]) == 2
    assert all(evt["latency_ms"] >= 800 for evt in detail["correlated_events"])

    # Acknowledge incident
    ack_resp = await client.patch(
        f"/api/v1/incidents/{inc['id']}",
        json={"status": "acknowledged", "summary": "Investigating slow DB query"},
    )
    assert ack_resp.status_code == 200
    assert ack_resp.json()["status"] == "acknowledged"
    assert ack_resp.json()["summary"] == "Investigating slow DB query"
    assert ack_resp.json()["resolved_at"] is None

    # Resolve incident -> resolved_at is populated
    resolve_resp = await client.patch(
        f"/api/v1/incidents/{inc['id']}",
        json={"status": "resolved", "summary": "Added index on checkout_items"},
    )
    assert resolve_resp.status_code == 200
    resolved = resolve_resp.json()
    assert resolved["status"] == "resolved"
    assert resolved["resolved_at"] is not None

    # Re-opening clears resolved_at
    reopen_resp = await client.patch(
        f"/api/v1/incidents/{inc['id']}",
        json={"status": "open"},
    )
    assert reopen_resp.status_code == 200
    assert reopen_resp.json()["status"] == "open"
    assert reopen_resp.json()["resolved_at"] is None


async def test_overview_and_timeseries_metrics(client: httpx.AsyncClient) -> None:
    src_a = await _create_source(client, "Alpha API", error_threshold_pct=10.0)
    src_b = await _create_source(client, "Beta API", error_threshold_pct=50.0)

    latencies_a = [100, 120, 150, 200, 250, 300, 350, 400, 450, 1000]
    for idx, lat in enumerate(latencies_a):
        status_code = 500 if idx >= 8 else 200  # 2 errors out of 10 (20%)
        await _ingest(
            client,
            src_a["source_key"],
            status_code=status_code,
            latency_ms=lat,
        )

    await _ingest(client, src_b["source_key"], status_code=200, latency_ms=50)
    await _ingest(client, src_b["source_key"], status_code=200, latency_ms=150)

    # Trigger incident on Alpha API (20% >= 10%)
    eval_resp = await client.post("/api/v1/incidents/evaluate")
    assert eval_resp.status_code == 200
    assert eval_resp.json()["created_incidents"] == 1

    overview_resp = await client.get(
        "/api/v1/metrics/overview",
        params={"window": "1h"},
    )
    assert overview_resp.status_code == 200
    overview = overview_resp.json()
    assert overview["window"] == "1h"
    assert overview["total_requests"] == 12
    assert overview["error_rate_pct"] == pytest.approx(16.67, abs=0.05)
    assert overview["open_incidents"] == 1
    assert overview["p95_latency_ms"] >= 450.0
    assert len(overview["per_source"]) == 2

    alpha_breakdown = next(
        row for row in overview["per_source"] if row["source_id"] == src_a["id"]
    )
    assert alpha_breakdown["total_requests"] == 10
    assert alpha_breakdown["error_count"] == 2
    assert alpha_breakdown["error_rate_pct"] == 20.0
    assert alpha_breakdown["open_incidents"] == 1
    # PostgreSQL percentile_cont(0.95) over [100,120,150,200,250,300,350,400,450,1000]
    # index = 0.95 * 9 = 8.55 -> 450 + 0.55 * (1000 - 450) = 752.5
    assert alpha_breakdown["p95_latency_ms"] == pytest.approx(752.5, abs=0.1)

    ts_resp = await client.get(
        "/api/v1/metrics/timeseries",
        params={"window": "15m", "source_id": src_a["id"], "bucket": "1m"},
    )
    assert ts_resp.status_code == 200
    ts = ts_resp.json()
    assert ts["window"] == "15m"
    assert ts["bucket_size"] == "1m"
    assert len(ts["points"]) >= 1
    assert sum(p["requests"] for p in ts["points"]) == 10
    assert sum(p["errors"] for p in ts["points"]) == 2


async def test_webhook_replay_success_and_missing_target(
    client: httpx.AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # 1. Source without target_url returns 400 on replay
    no_target_src = await _create_source(client, "No Target", target_url=None)
    evt_no_target = await _ingest(client, no_target_src["source_key"])

    missing_target_resp = await client.post(
        f"/api/v1/events/{evt_no_target['id']}/replay"
    )
    assert missing_target_resp.status_code == 400

    # 2. Nonexistent event returns 404
    assert (
        await client.post(f"/api/v1/events/{uuid.uuid4()}/replay")
    ).status_code == 404

    # 3. Successful replay with mocked outbound httpx.AsyncClient
    target_src = await _create_source(
        client,
        "Replay Target",
        target_url="https://downstream.example.com/webhooks/orders",
    )
    evt = await _ingest(
        client,
        target_src["source_key"],
        method="POST",
        path="/webhooks/orders/created",
        status_code=502,
        headers={
            "Host": "internal.local",
            "Content-Length": "999",
            "X-Webhook-Signature": "sig_123",
        },
        payload={"order_id": "ord_777"},
    )

    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.text = '{"received": true}'

    mock_client_instance = MagicMock()
    mock_client_instance.request = AsyncMock(return_value=mock_response)

    class _MockAsyncClient:
        def __init__(self, *args, **kwargs) -> None:
            pass

        async def __aenter__(self):
            return mock_client_instance

        async def __aexit__(self, exc_type, exc, tb) -> None:
            return None

    monkeypatch.setattr("app.services.replay_service.httpx.AsyncClient", _MockAsyncClient)

    replay_resp = await client.post(f"/api/v1/events/{evt['id']}/replay")
    assert replay_resp.status_code == 200
    result = replay_resp.json()
    assert result["event_id"] == evt["id"]
    assert result["target_url"] == "https://downstream.example.com/webhooks/orders"
    assert result["status_code"] == 200
    assert result["response_body_preview"] == '{"received": true}'
    assert result["error_message"] is None

    mock_client_instance.request.assert_awaited_once()
    call_args, call_kwargs = mock_client_instance.request.call_args
    assert call_args == ("POST", "https://downstream.example.com/webhooks/orders")
    assert call_kwargs["json"] == {"order_id": "ord_777"}
    assert "Host" not in call_kwargs["headers"]
    assert "Content-Length" not in call_kwargs["headers"]
    assert call_kwargs["headers"]["X-Webhook-Signature"] == "sig_123"


async def test_sse_broadcaster_receives_ingested_event_and_incident(
    client: httpx.AsyncClient,
) -> None:
    source = await _create_source(client, "Stream Source", error_threshold_pct=5.0)
    queue = broadcaster.subscribe()
    try:
        await _ingest(
            client,
            source["source_key"],
            status_code=500,
            error_message="Boom",
        )
        frame_1 = await queue.get()
        assert frame_1.startswith("event: event_ingested\n")
        payload_1 = json.loads(frame_1.split("data: ", 1)[1].strip())
        assert payload_1["status_code"] == 500

        await client.post("/api/v1/incidents/evaluate")
        frame_2 = await queue.get()
        assert frame_2.startswith("event: incident_created\n")
        payload_2 = json.loads(frame_2.split("data: ", 1)[1].strip())
        assert payload_2["source_id"] == source["id"]
        assert payload_2["status"] == "open"
    finally:
        broadcaster.unsubscribe(queue)
