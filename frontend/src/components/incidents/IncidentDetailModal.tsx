import { useEffect, useState } from "react";
import {
  AlertOctagon,
  CheckCircle2,
  Eye,
  RotateCcw,
  Save,
  X,
} from "lucide-react";
import { getIncident, updateIncident } from "../../api/incidents";
import type {
  IncidentDetail,
  IncidentRead,
  IncidentStatus,
} from "../../types/api";

interface IncidentDetailModalProps {
  incident: IncidentRead | null;
  liveTick: number;
  onClose: () => void;
  onUpdated: (updated: IncidentRead) => void;
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export function IncidentDetailModal({
  incident,
  liveTick,
  onClose,
  onUpdated,
}: IncidentDetailModalProps) {
  const [detail, setDetail] = useState<IncidentDetail | null>(null);
  const [summaryDraft, setSummaryDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!incident) {
      setDetail(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    void getIncident(incident.id)
      .then((data) => {
        if (cancelled) return;
        setDetail(data);
        setSummaryDraft(data.summary ?? "");
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load incident details"
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [incident, liveTick]);

  useEffect(() => {
    if (!incident) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [incident, onClose]);

  if (!incident) return null;

  const active = detail ?? { ...incident, correlated_events: [] };

  const handleTriage = async (nextStatus?: IncidentStatus) => {
    setSaving(true);
    setError(null);
    try {
      const updated = await updateIncident(active.id, {
        ...(nextStatus ? { status: nextStatus } : {}),
        summary: summaryDraft,
      });
      setDetail((prev) =>
        prev
          ? { ...prev, ...updated }
          : { ...updated, correlated_events: [] }
      );
      onUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update incident");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div
        className="w-full max-w-3xl max-h-[90vh] rounded-xl border border-slate-800 bg-slate-950 shadow-2xl flex flex-col overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="incident-modal-title"
      >
        <div className="px-6 py-4 border-b border-slate-800 flex items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                  active.status === "open"
                    ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                    : active.status === "acknowledged"
                      ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                      : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                }`}
              >
                {active.status === "open" ? (
                  <AlertOctagon className="h-3 w-3" />
                ) : active.status === "acknowledged" ? (
                  <Eye className="h-3 w-3" />
                ) : (
                  <CheckCircle2 className="h-3 w-3" />
                )}
                {active.status}
              </span>
              <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] font-mono text-slate-300">
                {active.trigger_reason}
              </span>
              <span className="text-xs text-slate-400">
                {active.source_name ?? active.source_id}
              </span>
            </div>
            <h3
              id="incident-modal-title"
              className="text-base font-semibold text-slate-100"
            >
              {active.title}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800"
            aria-label="Close incident modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {error ? (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          ) : null}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-xs">
            <div>
              <div className="text-slate-500 mb-0.5">Matched Events</div>
              <div className="font-mono font-semibold text-slate-100">
                {active.event_count}
              </div>
            </div>
            <div>
              <div className="text-slate-500 mb-0.5">Started At</div>
              <div className="font-mono text-slate-200">
                {formatTimestamp(active.started_at)}
              </div>
            </div>
            <div>
              <div className="text-slate-500 mb-0.5">Resolved At</div>
              <div className="font-mono text-slate-200">
                {active.resolved_at ? formatTimestamp(active.resolved_at) : "—"}
              </div>
            </div>
          </div>

          <section className="space-y-2.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Diagnostic Summary &amp; Triage Notes
            </label>
            <textarea
              rows={3}
              value={summaryDraft}
              onChange={(e) => setSummaryDraft(e.target.value)}
              placeholder="Add investigation findings, root cause, or mitigation notes..."
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleTriage()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 disabled:opacity-50 transition-colors"
              >
                <Save className="h-3.5 w-3.5" />
                Save Notes
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {active.status !== "acknowledged" && active.status !== "resolved" ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleTriage("acknowledged")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-1.5 text-xs font-medium text-amber-200 disabled:opacity-50 transition-colors"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Acknowledge
                  </button>
                ) : null}

                {active.status !== "resolved" ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleTriage("resolved")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50 transition-colors"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Resolve Incident
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleTriage("open")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 px-3 py-1.5 text-xs font-medium text-rose-200 disabled:opacity-50 transition-colors"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reopen
                  </button>
                )}
              </div>
            </div>
          </section>

          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Correlated Anomalous Events
              </h4>
              {loading ? (
                <span className="text-[11px] text-slate-500">Loading...</span>
              ) : (
                <span className="text-[11px] font-mono text-slate-500">
                  {active.correlated_events.length} shown
                </span>
              )}
            </div>

            {active.correlated_events.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-center text-xs text-slate-500">
                No correlated events captured yet.
              </div>
            ) : (
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 bg-slate-950/60 text-[11px] uppercase tracking-wider text-slate-400">
                        <th className="px-3 py-2">Time</th>
                        <th className="px-3 py-2">Endpoint</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2 text-right">Latency</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {active.correlated_events.map((evt) => (
                        <tr key={evt.id} className="hover:bg-slate-800/40">
                          <td className="px-3 py-2 font-mono text-slate-400 whitespace-nowrap">
                            {formatTimestamp(evt.created_at)}
                          </td>
                          <td className="px-3 py-2 font-mono text-slate-200 max-w-xs">
                            <div className="truncate">
                              <span className="text-slate-400 mr-1.5">
                                {evt.method}
                              </span>
                              {evt.path}
                            </div>
                            {evt.error_message ? (
                              <div className="text-[11px] text-rose-300 truncate">
                                {evt.error_message}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-3 py-2 font-mono whitespace-nowrap">
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[11px] ${
                                evt.status_code >= 500
                                  ? "border-rose-500/30 bg-rose-500/15 text-rose-300"
                                  : "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                              }`}
                            >
                              {evt.status_code}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-mono text-right text-amber-300 whitespace-nowrap">
                            {evt.latency_ms} ms
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
