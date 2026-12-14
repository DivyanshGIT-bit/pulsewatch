import { useState } from "react";
import type { TimeseriesPoint } from "../../types/api";

interface LatencyErrorChartProps {
  points: TimeseriesPoint[];
  bucketSize: string;
}

function formatBucketLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatBucketFull(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function LatencyErrorChart({
  points,
  bucketSize,
}: LatencyErrorChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
        No time-series data recorded in this window yet. Send traffic with the simulator to populate charts.
      </div>
    );
  }

  const activeIdx =
    hoveredIdx !== null && hoveredIdx < points.length
      ? hoveredIdx
      : points.length - 1;
  const activePoint = points[activeIdx];

  const width = 640;
  const height = 210;
  const padLeft = 46;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxRequests = Math.max(1, ...points.map((p) => p.requests));
  const maxLatency = Math.max(
    100,
    ...points.map((p) => Math.max(p.p95_latency_ms, p.avg_latency_ms))
  );

  const stepX = points.length > 1 ? plotW / (points.length - 1) : plotW / 2;
  const barSlotW = plotW / Math.max(points.length, 1);
  const barW = Math.max(4, Math.min(28, barSlotW * 0.62));

  const xForIndex = (idx: number): number =>
    points.length === 1 ? padLeft + plotW / 2 : padLeft + idx * stepX;

  const yForLatency = (ms: number): number =>
    padTop + plotH - (ms / maxLatency) * plotH;

  const p95Polyline = points
    .map((p, i) => `${xForIndex(i).toFixed(1)},${yForLatency(p.p95_latency_ms).toFixed(1)}`)
    .join(" ");

  const avgPolyline = points
    .map((p, i) => `${xForIndex(i).toFixed(1)},${yForLatency(p.avg_latency_ms).toFixed(1)}`)
    .join(" ");

  const p95Area =
    points.length > 1
      ? `M ${xForIndex(0).toFixed(1)},${(padTop + plotH).toFixed(1)} ` +
        points
          .map(
            (p, i) =>
              `L ${xForIndex(i).toFixed(1)},${yForLatency(p.p95_latency_ms).toFixed(1)}`
          )
          .join(" ") +
        ` L ${xForIndex(points.length - 1).toFixed(1)},${(padTop + plotH).toFixed(1)} Z`
      : "";

  const labelIndices =
    points.length <= 4
      ? points.map((_, i) => i)
      : [0, Math.floor((points.length - 1) / 2), points.length - 1];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800/90 bg-slate-900/50 px-4 py-2.5 text-xs">
        <div className="font-mono text-slate-300">
          Bucket ({bucketSize}):{" "}
          <span className="text-slate-100 font-semibold">
            {formatBucketFull(activePoint.bucket)}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-4 font-mono">
          <span className="text-emerald-300">
            Req: {activePoint.requests}
          </span>
          <span className="text-rose-300">Err: {activePoint.errors}</span>
          <span className="text-amber-300">
            p95: {Math.round(activePoint.p95_latency_ms)} ms
          </span>
          <span className="text-sky-300">
            Avg: {Math.round(activePoint.avg_latency_ms)} ms
          </span>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Requests &amp; 5xx Errors
            </h3>
            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm bg-emerald-500/80" />
                Requests
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm bg-rose-500" />
                5xx Errors
              </span>
            </div>
          </div>

          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-52 select-none"
            onMouseLeave={() => setHoveredIdx(null)}
          >
            {[0, 0.5, 1].map((frac) => {
              const y = padTop + plotH * (1 - frac);
              const val = Math.round(maxRequests * frac);
              return (
                <g key={frac}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    stroke="#1e293b"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padLeft - 6}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-slate-500 text-[10px] font-mono"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {points.map((point, idx) => {
              const cx = padLeft + idx * barSlotW + barSlotW / 2;
              const reqH = (point.requests / maxRequests) * plotH;
              const errH = (point.errors / maxRequests) * plotH;
              const isActive = activeIdx === idx;
              return (
                <g
                  key={point.bucket}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  className="cursor-pointer"
                >
                  <rect
                    x={cx - barSlotW / 2}
                    y={padTop}
                    width={barSlotW}
                    height={plotH}
                    fill={isActive ? "rgba(148,163,184,0.08)" : "transparent"}
                  />
                  <rect
                    x={cx - barW / 2}
                    y={padTop + plotH - reqH}
                    width={barW}
                    height={Math.max(reqH, point.requests > 0 ? 2 : 0)}
                    rx={2}
                    fill={isActive ? "#34d399" : "rgba(16, 185, 129, 0.65)"}
                  />
                  {point.errors > 0 ? (
                    <rect
                      x={cx - barW / 2}
                      y={padTop + plotH - errH}
                      width={barW}
                      height={Math.max(errH, 3)}
                      rx={2}
                      fill="#f43f5e"
                    />
                  ) : null}
                </g>
              );
            })}

            {labelIndices.map((idx) => {
              const cx = padLeft + idx * barSlotW + barSlotW / 2;
              return (
                <text
                  key={idx}
                  x={cx}
                  y={height - 6}
                  textAnchor="middle"
                  className="fill-slate-500 text-[10px] font-mono"
                >
                  {formatBucketLabel(points[idx].bucket)}
                </text>
              );
            })}
          </svg>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Latency Trends (ms)
            </h3>
            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-3 bg-amber-400" />
                p95
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-3 bg-sky-400" />
                Avg
              </span>
            </div>
          </div>

          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-52 select-none"
            onMouseLeave={() => setHoveredIdx(null)}
          >
            {[0, 0.5, 1].map((frac) => {
              const y = padTop + plotH * (1 - frac);
              const val = Math.round(maxLatency * frac);
              return (
                <g key={frac}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    stroke="#1e293b"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padLeft - 6}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-slate-500 text-[10px] font-mono"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {p95Area ? (
              <path d={p95Area} fill="rgba(251, 191, 36, 0.12)" />
            ) : null}

            {points.length > 1 ? (
              <>
                <polyline
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth={1.75}
                  strokeDasharray="4 3"
                  points={avgPolyline}
                />
                <polyline
                  fill="none"
                  stroke="#fbbf24"
                  strokeWidth={2.25}
                  points={p95Polyline}
                />
              </>
            ) : null}

            {points.map((point, idx) => {
              const cx = xForIndex(idx);
              const cyP95 = yForLatency(point.p95_latency_ms);
              const cyAvg = yForLatency(point.avg_latency_ms);
              const isActive = activeIdx === idx;
              return (
                <g
                  key={point.bucket}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  className="cursor-pointer"
                >
                  <rect
                    x={cx - Math.max(stepX / 2, 12)}
                    y={padTop}
                    width={Math.max(stepX, 24)}
                    height={plotH}
                    fill="transparent"
                  />
                  {isActive ? (
                    <line
                      x1={cx}
                      y1={padTop}
                      x2={cx}
                      y2={padTop + plotH}
                      stroke="#334155"
                      strokeWidth={1}
                    />
                  ) : null}
                  <circle
                    cx={cx}
                    cy={cyAvg}
                    r={isActive ? 4 : 2.5}
                    fill="#38bdf8"
                  />
                  <circle
                    cx={cx}
                    cy={cyP95}
                    r={isActive ? 4.5 : 3}
                    fill="#fbbf24"
                  />
                </g>
              );
            })}

            {labelIndices.map((idx) => (
              <text
                key={idx}
                x={xForIndex(idx)}
                y={height - 6}
                textAnchor="middle"
                className="fill-slate-500 text-[10px] font-mono"
              >
                {formatBucketLabel(points[idx].bucket)}
              </text>
            ))}
          </svg>
        </div>
      </div>
    </div>
  );
}
