from __future__ import annotations

import random
import uuid
from typing import Any, Literal

SimulationMode = Literal["healthy", "latency", "errors", "mixed"]

_REGIONS = ("us-east-1", "us-west-2", "eu-west-1", "ap-south-1")
_CURRENCIES = ("USD", "EUR", "GBP", "INR")
_CARRIERS = ("fedex", "ups", "dhl", "bluedart")
_WAREHOUSES = ("wh-east-01", "wh-central-02", "wh-eu-01")

_HEALTHY_TEMPLATES = (
    ("POST", "/webhooks/stripe/payment_succeeded"),
    ("POST", "/webhooks/orders/created"),
    ("PUT", "/api/v1/inventory/reserve"),
    ("GET", "/api/v1/customers/profile"),
    ("POST", "/webhooks/shipping/dispatched"),
)

_ERROR_CATALOG = (
    (
        500,
        "Unhandled UpstreamSerializationError while processing webhook payload",
        "POST",
        "/webhooks/stripe/payment_succeeded",
    ),
    (
        500,
        "Database deadlock detected while updating order_ledger row",
        "POST",
        "/webhooks/orders/created",
    ),
    (
        502,
        "Bad Gateway: upstream payment gateway returned malformed TLS handshake",
        "POST",
        "/webhooks/stripe/charge_refunded",
    ),
    (
        503,
        "Service Unavailable: downstream inventory worker pool exhausted",
        "PUT",
        "/api/v1/inventory/reserve",
    ),
)


def _base_headers(attempt: int = 1) -> dict[str, Any]:
    return {
        "content-type": "application/json",
        "user-agent": "PulseWatch-Simulator/1.0",
        "x-request-id": str(uuid.uuid4()),
        "x-webhook-signature": f"t=1734130000,v1={uuid.uuid4().hex}",
        "x-delivery-attempt": str(attempt),
    }


def _sample_payload(path: str) -> dict[str, Any]:
    event_id = f"evt_{uuid.uuid4().hex[:12]}"
    region = random.choice(_REGIONS)

    if "stripe" in path or "payment" in path:
        return {
            "event_id": event_id,
            "type": "payment_intent.succeeded",
            "region": region,
            "data": {
                "payment_intent_id": f"pi_{uuid.uuid4().hex[:14]}",
                "customer_id": f"cus_{random.randint(10000, 99999)}",
                "amount_cents": random.choice([1999, 4900, 12500, 29900]),
                "currency": random.choice(_CURRENCIES),
            },
        }
    if "inventory" in path:
        return {
            "event_id": event_id,
            "type": "inventory.reservation",
            "region": region,
            "data": {
                "reservation_id": f"res_{uuid.uuid4().hex[:10]}",
                "sku": f"SKU-{random.randint(100, 999)}",
                "warehouse": random.choice(_WAREHOUSES),
                "quantity": random.randint(1, 8),
            },
        }
    if "shipping" in path:
        return {
            "event_id": event_id,
            "type": "shipment.dispatched",
            "region": region,
            "data": {
                "shipment_id": f"shp_{uuid.uuid4().hex[:10]}",
                "carrier": random.choice(_CARRIERS),
                "tracking_number": f"TRK{random.randint(10000000, 99999999)}",
            },
        }
    if "profile" in path:
        return {
            "event_id": event_id,
            "type": "customer.lookup",
            "region": region,
            "data": {
                "customer_id": f"cus_{random.randint(10000, 99999)}",
                "tier": random.choice(["free", "pro", "enterprise"]),
                "cache_hit": random.choice([True, False]),
            },
        }
    return {
        "event_id": event_id,
        "type": "order.created",
        "region": region,
        "data": {
            "order_id": f"ord_{uuid.uuid4().hex[:10]}",
            "items_count": random.randint(1, 6),
            "total_usd": round(random.uniform(19.0, 480.0), 2),
        },
    }


def generate_healthy_event() -> dict[str, Any]:
    """Generate a normal 2xx API/webhook telemetry event."""
    method, path = random.choice(_HEALTHY_TEMPLATES)
    status_code = random.choice([200, 200, 200, 201, 202])
    if method == "GET":
        status_code = 200
    return {
        "method": method,
        "path": path,
        "status_code": status_code,
        "latency_ms": random.randint(80, 350),
        "headers": _base_headers(),
        "payload": _sample_payload(path),
        "error_message": None,
    }


def generate_latency_spike_event() -> dict[str, Any]:
    """Generate a 200 response experiencing elevated latency."""
    method, path = random.choice(_HEALTHY_TEMPLATES)
    latency_ms = random.randint(1200, 2600)
    payload = _sample_payload(path)
    payload["diagnostics"] = {
        "upstream_wait_ms": int(latency_ms * 0.82),
        "db_pool_wait_ms": int(latency_ms * 0.14),
    }
    return {
        "method": method,
        "path": path,
        "status_code": 200,
        "latency_ms": latency_ms,
        "headers": _base_headers(),
        "payload": payload,
        "error_message": None,
    }


def generate_error_burst_event() -> dict[str, Any]:
    """Generate a 5xx failure event with error context and payload."""
    status_code, error_message, method, path = random.choice(_ERROR_CATALOG)
    latency_ms = (
        random.randint(1500, 2800)
        if status_code == 503
        else random.randint(120, 850)
    )
    payload = _sample_payload(path)
    payload["failure"] = {
        "retryable": status_code in (502, 503),
        "attempt": random.randint(1, 3),
        "code": f"ERR_HTTP_{status_code}",
    }
    return {
        "method": method,
        "path": path,
        "status_code": status_code,
        "latency_ms": latency_ms,
        "headers": _base_headers(attempt=payload["failure"]["attempt"]),
        "payload": payload,
        "error_message": error_message,
    }


def build_event(mode: SimulationMode) -> dict[str, Any]:
    """Build an event payload according to the selected simulation mode."""
    if mode == "healthy":
        return generate_healthy_event()
    if mode == "latency":
        return generate_latency_spike_event()
    if mode == "errors":
        return generate_error_burst_event()

    # mixed mode: 70% healthy, 15% latency spike, 15% 5xx error burst
    roll = random.random()
    if roll < 0.70:
        return generate_healthy_event()
    if roll < 0.85:
        return generate_latency_spike_event()
    return generate_error_burst_event()
