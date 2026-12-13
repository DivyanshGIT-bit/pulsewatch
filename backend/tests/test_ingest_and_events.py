import uuid

import httpx


async def _create_source(client: httpx.AsyncClient, name: str) -> dict:
    resp = await client.post("/api/v1/sources", json={"name": name})
    assert resp.status_code == 201
    return resp.json()


async def test_ingest_event_returns_202_and_persists(client: httpx.AsyncClient) -> None:
    source = await _create_source(client, "Stripe Webhooks")

    ingest_resp = await client.post(
        f"/api/v1/ingest/{source['source_key']}",
        json={
            "method": "post",
            "path": "/webhooks/stripe/invoice_paid",
            "status_code": 202,
            "latency_ms": 145,
            "headers": {"x-stripe-signature": "t=1,v1=abc"},
            "payload": {"invoice_id": "in_123", "amount": 4900},
            "error_message": None,
        },
    )
    assert ingest_resp.status_code == 202
    body = ingest_resp.json()
    assert body["status"] == "accepted"
    assert body["source_id"] == source["id"]
    event_id = body["id"]

    detail_resp = await client.get(f"/api/v1/events/{event_id}")
    assert detail_resp.status_code == 200
    detail = detail_resp.json()
    assert detail["id"] == event_id
    assert detail["method"] == "POST"
    assert detail["path"] == "/webhooks/stripe/invoice_paid"
    assert detail["status_code"] == 202
    assert detail["latency_ms"] == 145
    assert detail["headers"] == {"x-stripe-signature": "t=1,v1=abc"}
    assert detail["payload"] == {"invoice_id": "in_123", "amount": 4900}


async def test_ingest_unknown_source_key_returns_404(client: httpx.AsyncClient) -> None:
    resp = await client.post(
        "/api/v1/ingest/nonexistent-key",
        json={
            "method": "POST",
            "path": "/webhooks/unknown",
            "status_code": 200,
            "latency_ms": 50,
        },
    )
    assert resp.status_code == 404


async def test_list_events_filtering_and_pagination(client: httpx.AsyncClient) -> None:
    src_a = await _create_source(client, "Source A")
    src_b = await _create_source(client, "Source B")

    events_to_seed = [
        (
            src_a["source_key"],
            {
                "method": "POST",
                "path": "/webhooks/orders/created",
                "status_code": 201,
                "latency_ms": 110,
                "payload": {"order_id": "ord_1"},
            },
        ),
        (
            src_a["source_key"],
            {
                "method": "POST",
                "path": "/webhooks/orders/failed",
                "status_code": 502,
                "latency_ms": 1500,
                "error_message": "Upstream payment gateway timeout",
                "payload": {"order_id": "ord_2"},
            },
        ),
        (
            src_a["source_key"],
            {
                "method": "GET",
                "path": "/api/v1/inventory/stock",
                "status_code": 200,
                "latency_ms": 1850,
                "payload": {"sku": "SKU-42"},
            },
        ),
        (
            src_b["source_key"],
            {
                "method": "PUT",
                "path": "/api/v1/shipping/label",
                "status_code": 500,
                "latency_ms": 320,
                "error_message": "Database deadlock detected",
                "payload": {"shipment_id": "shp_9"},
            },
        ),
    ]

    for key, payload in events_to_seed:
        r = await client.post(f"/api/v1/ingest/{key}", json=payload)
        assert r.status_code == 202

    # Filter by source_id
    by_source = await client.get("/api/v1/events", params={"source_id": src_a["id"]})
    assert by_source.status_code == 200
    assert by_source.json()["total"] == 3

    # Filter by exact status_code
    by_status = await client.get("/api/v1/events", params={"status_code": 502})
    assert by_status.status_code == 200
    assert by_status.json()["total"] == 1
    assert by_status.json()["items"][0]["path"] == "/webhooks/orders/failed"

    # Filter by min_latency_ms
    slow = await client.get("/api/v1/events", params={"min_latency_ms": 1400})
    assert slow.status_code == 200
    assert slow.json()["total"] == 2

    # Search matching path
    search_path = await client.get("/api/v1/events", params={"search": "inventory"})
    assert search_path.status_code == 200
    assert search_path.json()["total"] == 1
    assert search_path.json()["items"][0]["path"] == "/api/v1/inventory/stock"

    # Search matching error_message
    search_err = await client.get("/api/v1/events", params={"search": "deadlock"})
    assert search_err.status_code == 200
    assert search_err.json()["total"] == 1
    assert search_err.json()["items"][0]["source_id"] == src_b["id"]

    # Pagination
    page1 = await client.get("/api/v1/events", params={"limit": 2, "offset": 0})
    page2 = await client.get("/api/v1/events", params={"limit": 2, "offset": 2})
    assert page1.status_code == 200 and page2.status_code == 200
    p1_data = page1.json()
    p2_data = page2.json()
    assert p1_data["total"] == 4
    assert p1_data["limit"] == 2
    assert p1_data["offset"] == 0
    assert len(p1_data["items"]) == 2
    assert len(p2_data["items"]) == 2
    p1_ids = {item["id"] for item in p1_data["items"]}
    p2_ids = {item["id"] for item in p2_data["items"]}
    assert p1_ids.isdisjoint(p2_ids)


async def test_get_missing_event_returns_404(client: httpx.AsyncClient) -> None:
    missing_id = str(uuid.uuid4())
    resp = await client.get(f"/api/v1/events/{missing_id}")
    assert resp.status_code == 404
