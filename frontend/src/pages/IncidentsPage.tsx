import { useCallback, useEffect, useState } from "react";
import { Play, RefreshCw } from "lucide-react";
import { evaluateIncidents, listIncidents } from "../api/incidents";
import { listSources } from "../api/sources";
import { IncidentDetailModal } from "../components/incidents/IncidentDetailModal";
import { IncidentList } from "../components/incidents/IncidentList";
import type { IncidentRead, IncidentStatus, Source } from "../types/api";

interface IncidentsPageProps {
  liveTick: number;
  onOpenCountChange?: (count: number) => void;
}

const STATUS_TABS: { label: string; value: IncidentStatus | "all" }[] = [
  { label: "All", value: "all" },
  { label: "Open", value: "open" },
  { label: "Acknowledged", value: "acknowledged" },
  { label: "Resolved", value: "resolved" },
];

export function IncidentsPage({
  liveTick,
  onOpenCountChange,
}: IncidentsPageProps) {
  const [sources, setSources] = useState<Source[]>([]);
  const [incidents, setIncidents] = useState<IncidentRead[]>([]);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<IncidentStatus | "all">(
    "all"
  );
  const [sourceFilter, setSourceFilter] = useState("");
  const [selectedIncident, setSelectedIncident] =
    useState<IncidentRead | null>(null);
  const [loading, setLoading] = useState(true);
  const [evaluating, setEvaluating] = useState(false);
  const [evalMessage, setEvalMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void listSources()
      .then(setSources)
      .catch(() => {
        // Non-fatal
      });
  }, []);

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listIncidents({
        status: statusFilter === "all" ? undefined : statusFilter,
        source_id: sourceFilter || undefined,
        limit: 50,
      });
      setIncidents(data.items);
      setTotal(data.total);

      if (statusFilter === "all" && !sourceFilter && onOpenCountChange) {
        onOpenCountChange(
          data.items.filter((inc) => inc.status === "open").length
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load incidents");
    } finally {
      setLoading(false);
    }
  }, [onOpenCountChange, sourceFilter, statusFilter]);

  useEffect(() => {
    const delay = liveTick === 0 ? 0 : 350;
    const timer = window.setTimeout(() => {
      void loadIncidents();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [loadIncidents, liveTick]);

  const handleRunEvaluator = async () => {
    setEvaluating(true);
    setError(null);
    setEvalMessage(null);
    try {
      const res = await evaluateIncidents();
      setEvalMessage(
        `Evaluated ${res.evaluated_sources} source(s): ${res.created_incidents} created, ${res.updated_incidents} updated.`
      );
      await loadIncidents();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to run threshold evaluator"
      );
    } finally {
      setEvaluating(false);
    }
  };

  const handleIncidentUpdated = (updated: IncidentRead) => {
    setIncidents((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    setSelectedIncident(updated);
    void loadIncidents();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">
            Incident Triage Console
          </h2>
          <p className="text-sm text-slate-400">
            Track rolling-window threshold breaches, inspect correlated errors, and triage incidents manually.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadIncidents()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 transition-colors disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => void handleRunEvaluator()}
            disabled={evaluating}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-medium text-white transition-colors disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5" />
            {evaluating ? "Evaluating..." : "Run Evaluator Now"}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-slate-800 text-emerald-300 border border-slate-700"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            aria-label="Filter incidents by source"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
          >
            <option value="">All sources</option>
            {sources.map((src) => (
              <option key={src.id} value={src.id}>
                {src.name}
              </option>
            ))}
          </select>

          <span className="text-xs font-mono text-slate-500">
            {total} total
          </span>
        </div>
      </div>

      {evalMessage ? (
        <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          {evalMessage}
        </div>
      ) : null}

      {error ? (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      ) : null}

      <IncidentList
        incidents={incidents}
        loading={loading}
        onSelectIncident={setSelectedIncident}
      />

      <IncidentDetailModal
        incident={selectedIncident}
        liveTick={liveTick}
        onClose={() => setSelectedIncident(null)}
        onUpdated={handleIncidentUpdated}
      />
    </div>
  );
}
