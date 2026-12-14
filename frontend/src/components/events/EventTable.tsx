import { AlertCircle, ChevronLeft, ChevronRight } from "lucide-react";
import type { EventLog, Source } from "../../types/api";

interface EventTableProps {
  events: EventLog[];
  sourcesById: Record<string, Source>;
  selectedEventId: string | null;
  total: number;
  limit: number;
  offset: number;
  loading: boolean;
  onSelectEvent: (event: EventLog) => void;
  onPageChange: (nextOffset: number) => void;
  onLimitChange: (nextLimit: number) => void;
}

function statusBadgeClass(statusCode: number): string {
  if (statusCode >= 500) {
    return "bg-rose-500/15 text-rose-300 border-rose-500/30";
  }
  if (statusCode >= 400) {
    return "bg-amber-500/15 text-amber-300 border-amber-500/30";
  }
  if (statusCode >= 300) {
    return "bg-sky-500/15 text-sky-300 border-sky-500/30";
  }
  return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
}

function methodBadgeClass(method: string): string {
  switch (method.toUpperCase()) {
    case "POST":
      return "text-indigo-300 bg-indigo-500/10 border-indigo-500/25";
    case "PUT":
    case "PATCH":
      return "text-amber-300 bg-amber-500/10 border-amber-500/25";
    case "DELETE":
      return "text-rose-300 bg-rose-500/10 border-rose-500/25";
    default:
      return "text-slate-300 bg-slate-800 border-slate-700";
  }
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

export function EventTable({
  events,
  sourcesById,
  selectedEventId,
  total,
  limit,
  offset,
  loading,
  onSelectEvent,
  onPageChange,
  onLimitChange,
}: EventTableProps) {
  const startItem = total === 0 ? 0 : offset + 1;
  const endItem = Math.min(offset + events.length, total);
  const canPrev = offset > 0;
  const canNext = offset + limit < total;

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-950/60 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Source</th>
              <th className="px-4 py-3">Method</th>
              <th className="px-4 py-3">Path</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Latency</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70 text-xs">
            {loading && events.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-12 text-center text-slate-400"
                >
                  Loading event logs...
                </td>
              </tr>
            ) : events.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-12 text-center text-slate-400"
                >
                  No events match the current filters.
                </td>
              </tr>
            ) : (
              events.map((event) => {
                const source = sourcesById[event.source_id];
                const threshold = source?.latency_threshold_ms ?? 1000;
                const isSlow = event.latency_ms >= threshold;
                const isSelected = selectedEventId === event.id;

                return (
                  <tr
                    key={event.id}
                    onClick={() => onSelectEvent(event)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-emerald-500/10"
                        : "hover:bg-slate-800/50"
                    }`}
                  >
                    <td
                      className="px-4 py-3 font-mono text-slate-400 whitespace-nowrap"
                      title={event.created_at}
                    >
                      {formatTimestamp(event.created_at)}
                    </td>
                    <td className="px-4 py-3 text-slate-200 whitespace-nowrap max-w-[180px] truncate">
                      {source ? source.name : event.source_id.slice(0, 8)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-block rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold ${methodBadgeClass(
                          event.method
                        )}`}
                      >
                        {event.method}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-200 max-w-md">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="truncate">{event.path}</span>
                        {event.error_message ? (
                          <span
                            title={event.error_message}
                            className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-sans text-rose-300 shrink-0"
                          >
                            <AlertCircle className="h-3 w-3" />
                            error
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-block rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${statusBadgeClass(
                          event.status_code
                        )}`}
                      >
                        {event.status_code}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono whitespace-nowrap">
                      <span
                        title={
                          isSlow
                            ? `Exceeds threshold (${threshold} ms)`
                            : `Threshold: ${threshold} ms`
                        }
                        className={
                          isSlow
                            ? "text-amber-300 font-semibold"
                            : "text-slate-300"
                        }
                      >
                        {event.latency_ms} ms
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-slate-800 bg-slate-950/40 text-xs text-slate-400">
        <div>
          Showing <span className="font-mono text-slate-200">{startItem}</span>
          –<span className="font-mono text-slate-200">{endItem}</span> of{" "}
          <span className="font-mono text-slate-200">{total}</span> events
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5">
            <span>Rows:</span>
            <select
              value={limit}
              onChange={(e) => onLimitChange(Number(e.target.value))}
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs font-mono text-slate-200 focus:border-emerald-500 focus:outline-none"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </label>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!canPrev || loading}
              onClick={() => onPageChange(Math.max(0, offset - limit))}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-xs text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={!canNext || loading}
              onClick={() => onPageChange(offset + limit)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-xs text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
