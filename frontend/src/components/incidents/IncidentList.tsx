import { AlertOctagon, CheckCircle2, Clock, Eye } from "lucide-react";
import type { IncidentRead, IncidentStatus } from "../../types/api";

interface IncidentListProps {
  incidents: IncidentRead[];
  loading: boolean;
  onSelectIncident: (incident: IncidentRead) => void;
}

function statusBadge(status: IncidentStatus) {
  if (status === "open") {
    return {
      label: "Open",
      className: "border-rose-500/40 bg-rose-500/15 text-rose-300",
      Icon: AlertOctagon,
    };
  }
  if (status === "acknowledged") {
    return {
      label: "Acknowledged",
      className: "border-amber-500/40 bg-amber-500/15 text-amber-300",
      Icon: Eye,
    };
  }
  return {
    label: "Resolved",
    className: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
    Icon: CheckCircle2,
  };
}

function formatTriggerReason(reason: string): string {
  if (reason === "error_rate_exceeded") return "5xx Error Rate";
  if (reason === "latency_threshold_exceeded") return "Latency Threshold";
  return reason;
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

export function IncidentList({
  incidents,
  loading,
  onSelectIncident,
}: IncidentListProps) {
  if (loading && incidents.length === 0) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
        Loading incidents...
      </div>
    );
  }

  if (incidents.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-12 text-center space-y-2">
        <div className="text-sm font-medium text-slate-200">
          No incidents match the current filter
        </div>
        <p className="text-xs text-slate-500">
          Run the evaluator or inject latency/5xx bursts with the simulator to trigger threshold incidents.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {incidents.map((incident) => {
        const badge = statusBadge(incident.status);
        const BadgeIcon = badge.Icon;

        return (
          <button
            key={incident.id}
            type="button"
            onClick={() => onSelectIncident(incident)}
            className="w-full text-left rounded-xl border border-slate-800 bg-slate-900/70 hover:border-slate-700 hover:bg-slate-900 p-4 transition-colors space-y-2.5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badge.className}`}
                  >
                    <BadgeIcon className="h-3 w-3" />
                    {badge.label}
                  </span>
                  <span className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] font-mono text-slate-300">
                    {formatTriggerReason(incident.trigger_reason)}
                  </span>
                  <span className="text-xs text-slate-400">
                    {incident.source_name ?? incident.source_id.slice(0, 8)}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-slate-100">
                  {incident.title}
                </h3>
              </div>

              <div className="flex items-center gap-4 text-xs font-mono text-slate-400 shrink-0">
                <span className="rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1 text-slate-200">
                  {incident.event_count} events
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-slate-500" />
                  {formatTimestamp(incident.started_at)}
                </span>
              </div>
            </div>

            {incident.summary ? (
              <p className="text-xs text-slate-400 line-clamp-2">
                {incident.summary}
              </p>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
