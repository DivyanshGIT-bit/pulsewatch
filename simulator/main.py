from __future__ import annotations

import argparse
import asyncio
from dataclasses import dataclass
import os
import sys
import time

import httpx

from scenarios import SimulationMode, build_event


@dataclass
class SimulationStats:
    sent: int = 0
    accepted: int = 0
    failed: int = 0
    last_error: str | None = None


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="PulseWatch async traffic & fault-injection simulator",
    )
    parser.add_argument(
        "--base-url",
        default=os.environ.get("SIMULATOR_BASE_URL", "http://localhost:8000"),
        help="PulseWatch backend base URL (default: http://localhost:8000)",
    )
    parser.add_argument(
        "--source-key",
        default=None,
        help="Existing source_key to target; auto-creates a demo source if omitted",
    )
    parser.add_argument(
        "--mode",
        choices=["healthy", "latency", "errors", "mixed"],
        default="mixed",
        help="Traffic generation mode (default: mixed)",
    )
    parser.add_argument(
        "--count",
        type=int,
        default=50,
        help="Total number of events to send (default: 50)",
    )
    parser.add_argument(
        "--concurrency",
        type=int,
        default=10,
        help="Maximum concurrent in-flight requests (default: 10)",
    )
    args = parser.parse_args()
    if args.count < 1:
        parser.error("--count must be >= 1")
    if args.concurrency < 1:
        parser.error("--concurrency must be >= 1")
    return args


async def ensure_source_key(client: httpx.AsyncClient, source_key: str | None) -> str:
    if source_key:
        return source_key

    response = await client.post(
        "/api/v1/sources",
        json={
            "name": "Demo Payment & Order Webhooks",
            "target_url": "https://httpbin.org/post",
            "error_threshold_pct": 5.0,
            "latency_threshold_ms": 1000,
        },
    )
    response.raise_for_status()
    created = response.json()
    print(
        f"Created demo source -> name={created['name']!r}, "
        f"id={created['id']}, source_key={created['source_key']}"
    )
    return str(created["source_key"])


async def send_one(
    client: httpx.AsyncClient,
    semaphore: asyncio.Semaphore,
    source_key: str,
    mode: SimulationMode,
    stats: SimulationStats,
) -> None:
    payload = build_event(mode)
    async with semaphore:
        stats.sent += 1
        try:
            response = await client.post(f"/api/v1/ingest/{source_key}", json=payload)
            if response.status_code == 202:
                stats.accepted += 1
            else:
                stats.failed += 1
                stats.last_error = f"HTTP {response.status_code}: {response.text[:200]}"
        except httpx.HTTPError as exc:
            stats.failed += 1
            stats.last_error = str(exc)


async def run_simulation(
    base_url: str,
    source_key: str | None,
    mode: SimulationMode,
    count: int,
    concurrency: int,
) -> int:
    clean_base_url = base_url.rstrip("/")
    stats = SimulationStats()
    semaphore = asyncio.Semaphore(concurrency)

    start = time.perf_counter()
    async with httpx.AsyncClient(base_url=clean_base_url, timeout=15.0) as client:
        resolved_key = await ensure_source_key(client, source_key)
        tasks = [
            send_one(client, semaphore, resolved_key, mode, stats)
            for _ in range(count)
        ]
        await asyncio.gather(*tasks)
    elapsed = time.perf_counter() - start

    rate = stats.sent / elapsed if elapsed > 0 else 0.0
    print("\n--- PulseWatch Simulation Summary ---")
    print(f"Target URL   : {clean_base_url}")
    print(f"Source Key   : {resolved_key}")
    print(f"Mode         : {mode}")
    print(f"Sent         : {stats.sent}")
    print(f"202 Accepted : {stats.accepted}")
    print(f"Failed       : {stats.failed}")
    print(f"Elapsed      : {elapsed:.2f}s ({rate:.1f} req/s)")
    if stats.last_error:
        print(f"Last Error   : {stats.last_error}")

    return 0 if stats.accepted > 0 else 1


def main() -> None:
    args = parse_args()
    try:
        exit_code = asyncio.run(
            run_simulation(
                base_url=args.base_url,
                source_key=args.source_key,
                mode=args.mode,
                count=args.count,
                concurrency=args.concurrency,
            )
        )
    except httpx.HTTPError as exc:
        print(f"Simulator failed: {exc}", file=sys.stderr)
        sys.exit(1)
    sys.exit(exit_code)


if __name__ == "__main__":
    main()
