import { Activity, AlertOctagon, AlertTriangle, Gauge } from "lucide-react";
import type { OverviewMetrics } from "../../types/api";

interface KpiCardsProps {
  metrics: OverviewMetrics | null;
  loading: boolean;
  onOpenIncidents: () => void;
}

export function KpiCards({
  metrics,
  loading,
  onOpenIncidents,
}: KpiCardsProps) {
  const totalRequests = metrics?.total_requests ?? 0;
  const errorRate = metrics?.error_rate_pct ?? 0;
  const avgLatency = metrics?.avg_latency_ms ?? 0;
  const p95Latency = metrics?.p95_latency_ms ?? 0;
  const openIncidents = metrics?.open_incidents ?? 0;

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Total Requests</span>
          <Activity className="h-4 w-4 text-emerald-400" />
        </div>
        <div className="text-2xl font-semibold font-mono text-slate-100">
          {loading && !metrics ? "—" : totalRequests.toLocaleString()}
        </div>
        <div className="text-[11px] font-mono text-slate-500">
          Window: {metrics?.window ?? "—"}
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>5xx Error Rate</span>
          <AlertTriangle
            className={`h-4 w-4 ${
              errorRate >= 5
                ? "text-rose-400"
                : errorRate > 0
                  ? "text-amber-400"
                  : "text-emerald-400"
            }`}
          />
        </div>
        <div
          className={`text-2xl font-semibold font-mono ${
            errorRate >= 5
              ? "text-rose-300"
              : errorRate > 0
                ? "text-amber-300"
                : "text-emerald-300"
          }`}
        >
          {loading && !metrics ? "—" : `${errorRate.toFixed(2)}%`}
        </div>
        <div className="text-[11px] text-slate-500">
          HTTP 5xx delivery failures
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>p95 Latency</span>
          <Gauge
            className={`h-4 w-4 ${
              p95Latency >= 1000 ? "text-amber-400" : "text-sky-400"
            }`}
          />
        </div>
        <div
          className={`text-2xl font-semibold font-mono ${
            p95Latency >= 1000 ? "text-amber-300" : "text-slate-100"
          }`}
        >
          {loading && !metrics ? "—" : `${Math.round(p95Latency)} ms`}
        </div>
        <div className="text-[11px] font-mono text-slate-500">
          Avg: {loading && !metrics ? "—" : `${Math.round(avgLatency)} ms`}
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenIncidents}
        className={`text-left rounded-xl border p-4 space-y-2 transition-colors ${
          openIncidents > 0
            ? "border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/15"
            : "border-slate-800 bg-slate-900/70 hover:border-slate-700"
        }`}
      >
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className={openIncidents > 0 ? "text-rose-200" : undefined}>
            Open Incidents
          </span>
          <AlertOctagon
            className={`h-4 w-4 ${
              openIncidents > 0 ? "text-rose-400" : "text-slate-500"
            }`}
          />
        </div>
        <div
          className={`text-2xl font-semibold font-mono ${
            openIncidents > 0 ? "text-rose-300" : "text-slate-100"
          }`}
        >
          {loading && !metrics ? "—" : openIncidents}
        </div>
        <div className="text-[11px] text-slate-400">
          {openIncidents > 0 ? "Click to triage active incidents →" : "All clear"}
        </div>
      </button>
    </div>
  );
}
