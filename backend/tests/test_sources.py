import uuid

import httpx


async def test_create_source_autogenerates_key(client: httpx.AsyncClient) -> None:
    resp = await client.post(
        "/api/v1/sources",
        json={"name": "Billing Webhooks"},
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["name"] == "Billing Webhooks"
    assert isinstance(data["source_key"], str) and len(data["source_key"]) >= 24
    assert data["error_threshold_pct"] == 5.0
    assert data["latency_threshold_ms"] == 1000
    assert data["target_url"] is None


async def test_create_source_explicit_key_and_conflict(client: httpx.AsyncClient) -> None:
    payload = {
        "name": "Orders API",
        "source_key": "orders-prod-key",
        "target_url": "https://example.com/webhooks/orders",
        "error_threshold_pct": 2.5,
        "latency_threshold_ms": 650,
    }
    first = await client.post("/api/v1/sources", json=payload)
    assert first.status_code == 201
    assert first.json()["source_key"] == "orders-prod-key"

    duplicate = await client.post("/api/v1/sources", json=payload)
    assert duplicate.status_code == 409


async def test_list_and_get_source(client: httpx.AsyncClient) -> None:
    r1 = await client.post("/api/v1/sources", json={"name": "Source One"})
    r2 = await client.post("/api/v1/sources", json={"name": "Source Two"})
    assert r1.status_code == 201 and r2.status_code == 201

    list_resp = await client.get("/api/v1/sources")
    assert list_resp.status_code == 200
    items = list_resp.json()
    assert len(items) == 2
    names = {item["name"] for item in items}
    assert names == {"Source One", "Source Two"}

    source_id = r1.json()["id"]
    get_resp = await client.get(f"/api/v1/sources/{source_id}")
    assert get_resp.status_code == 200
    assert get_resp.json()["id"] == source_id
    assert get_resp.json()["name"] == "Source One"


async def test_patch_source_thresholds_and_target_url(client: httpx.AsyncClient) -> None:
    created = (
        await client.post(
            "/api/v1/sources",
            json={"name": "Payments", "target_url": "https://old.example.com/hook"},
        )
    ).json()
    source_id = created["id"]

    patch_resp = await client.patch(
        f"/api/v1/sources/{source_id}",
        json={
            "target_url": "https://new.example.com/hook",
            "error_threshold_pct": 1.5,
            "latency_threshold_ms": 400,
        },
    )
    assert patch_resp.status_code == 200
    updated = patch_resp.json()
    assert updated["name"] == "Payments"
    assert updated["target_url"] == "https://new.example.com/hook"
    assert updated["error_threshold_pct"] == 1.5
    assert updated["latency_threshold_ms"] == 400


async def test_delete_source_cascades_events(client: httpx.AsyncClient) -> None:
    created = (
        await client.post("/api/v1/sources", json={"name": "Cascade Source"})
    ).json()
    source_id = created["id"]
    source_key = created["source_key"]

    ingest_resp = await client.post(
        f"/api/v1/ingest/{source_key}",
        json={
            "method": "POST",
            "path": "/webhooks/test",
            "status_code": 200,
            "latency_ms": 120,
            "headers": {"x-test": "1"},
            "payload": {"ok": True},
        },
    )
    assert ingest_resp.status_code == 202
    event_id = ingest_resp.json()["id"]

    del_resp = await client.delete(f"/api/v1/sources/{source_id}")
    assert del_resp.status_code == 204

    assert (await client.get(f"/api/v1/sources/{source_id}")).status_code == 404
    assert (await client.get(f"/api/v1/events/{event_id}")).status_code == 404


async def test_missing_source_returns_404(client: httpx.AsyncClient) -> None:
    missing_id = str(uuid.uuid4())
    assert (await client.get(f"/api/v1/sources/{missing_id}")).status_code == 404
    assert (
        await client.patch(f"/api/v1/sources/{missing_id}", json={"name": "Nope"})
    ).status_code == 404
    assert (await client.delete(f"/api/v1/sources/{missing_id}")).status_code == 404
