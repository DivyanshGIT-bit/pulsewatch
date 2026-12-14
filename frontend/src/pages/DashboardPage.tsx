import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { getOverviewMetrics, getTimeseriesMetrics } from "../api/metrics";
import { listSources } from "../api/sources";
import { KpiCards } from "../components/metrics/KpiCards";
import { LatencyErrorChart } from "../components/metrics/LatencyErrorChart";
import type {
  OverviewMetrics,
  Source,
  TimeseriesResponse,
  TimeWindow,
} from "../types/api";

interface DashboardPageProps {
  timeWindow: TimeWindow;
  liveTick: number;
  onNavigateToIncidents: () => void;
  onInspectSourceEvents: (sourceId: string) => void;
}

export function DashboardPage({
  timeWindow,
  liveTick,
  onNavigateToIncidents,
  onInspectSourceEvents,
}: DashboardPageProps) {
  const [sources, setSources] = useState<Source[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState<string>("");
  const [overview, setOverview] = useState<OverviewMetrics | null>(null);
  const [timeseries, setTimeseries] = useState<TimeseriesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void listSources()
      .then(setSources)
      .catch(() => {
        // Non-fatal if source dropdown fails independently
      });
  }, []);

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = {
      window: timeWindow,
      source_id: selectedSourceId || undefined,
    };
    try {
      const [overviewRes, tsRes] = await Promise.all([
        getOverviewMetrics(params),
        getTimeseriesMetrics(params),
      ]);
      setOverview(overviewRes);
      setTimeseries(tsRes);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load observability metrics"
      );
    } finally {
      setLoading(false);
    }
  }, [selectedSourceId, timeWindow]);

  useEffect(() => {
    const delay = liveTick === 0 ? 0 : 450;
    const timer = window.setTimeout(() => {
      void loadMetrics();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [loadMetrics, liveTick]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">
            Observability Overview
          </h2>
          <p className="text-sm text-slate-400">
            Real-time request volume, 5xx error rates, p95 latency trends, and per-source health.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={selectedSourceId}
            onChange={(e) => setSelectedSourceId(e.target.value)}
            aria-label="Filter metrics by source"
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
          >
            <option value="">All sources</option>
            {sources.map((src) => (
              <option key={src.id} value={src.id}>
                {src.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void loadMetrics()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 transition-colors disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      ) : null}

      <KpiCards
        metrics={overview}
        loading={loading}
        onOpenIncidents={onNavigateToIncidents}
      />

      <LatencyErrorChart
        points={timeseries?.points ?? []}
        bucketSize={timeseries?.bucket_size ?? "—"}
      />

      <section className="rounded-xl border border-slate-800 bg-slate-900/70 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-200">
            Per-Source Health Breakdown
          </h3>
          <span className="text-xs font-mono text-slate-500">
            Window: {timeWindow}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/60 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3 text-right">Requests</th>
                <th className="px-4 py-3 text-right">5xx Errors</th>
                <th className="px-4 py-3 text-right">Error Rate</th>
                <th className="px-4 py-3 text-right">Avg Latency</th>
                <th className="px-4 py-3 text-right">p95 Latency</th>
                <th className="px-4 py-3 text-right">Open Incidents</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs">
              {!overview || overview.per_source.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-slate-400"
                  >
                    No registered sources yet.
                  </td>
                </tr>
              ) : (
                overview.per_source.map((row) => (
                  <tr
                    key={row.source_id}
                    onClick={() => onInspectSourceEvents(row.source_id)}
                    className="hover:bg-slate-800/50 cursor-pointer transition-colors"
                    title="Click to inspect events for this source"
                  >
                    <td className="px-4 py-3 font-medium text-slate-100">
                      {row.source_name}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-300">
                      {row.total_requests.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-300">
                      {row.error_count.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      <span
                        className={
                          row.error_rate_pct >= 5
                            ? "text-rose-300 font-semibold"
                            : row.error_rate_pct > 0
                              ? "text-amber-300"
                              : "text-emerald-300"
                        }
                      >
                        {row.error_rate_pct.toFixed(2)}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-300">
                      {Math.round(row.avg_latency_ms)} ms
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      <span
                        className={
                          row.p95_latency_ms >= 1000
                            ? "text-amber-300 font-semibold"
                            : "text-slate-200"
                        }
                      >
                        {Math.round(row.p95_latency_ms)} ms
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      {row.open_incidents > 0 ? (
                        <span className="inline-block rounded-full border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-300">
                          {row.open_incidents}
                        </span>
                      ) : (
                        <span className="text-slate-500">0</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
