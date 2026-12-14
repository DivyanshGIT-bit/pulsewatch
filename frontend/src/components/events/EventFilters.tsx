import { Filter, RefreshCw, Search, X } from "lucide-react";
import type { Source, TimeWindow } from "../../types/api";

export type StatusRange = "all" | "2xx" | "4xx" | "5xx";

export interface EventFilterState {
  sourceId: string;
  statusRange: StatusRange;
  exactStatusCode: string;
  minLatencyMs: string;
  search: string;
  applyTimeWindow: boolean;
}

interface EventFiltersProps {
  filters: EventFilterState;
  sources: Source[];
  timeWindow: TimeWindow;
  loading: boolean;
  onChange: (next: EventFilterState) => void;
  onReset: () => void;
  onRefresh: () => void;
}

export function EventFilters({
  filters,
  sources,
  timeWindow,
  loading,
  onChange,
  onReset,
  onRefresh,
}: EventFiltersProps) {
  const hasActiveFilters =
    filters.sourceId !== "" ||
    filters.statusRange !== "all" ||
    filters.exactStatusCode !== "" ||
    filters.minLatencyMs !== "" ||
    filters.search.trim() !== "" ||
    filters.applyTimeWindow;

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
        <div>
          <label className="block text-[11px] font-medium text-slate-400 mb-1">
            Source
          </label>
          <select
            value={filters.sourceId}
            onChange={(e) =>
              onChange({ ...filters, sourceId: e.target.value })
            }
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
          >
            <option value="">All sources</option>
            {sources.map((src) => (
              <option key={src.id} value={src.id}>
                {src.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-400 mb-1">
            Status Range
          </label>
          <select
            value={filters.statusRange}
            onChange={(e) =>
              onChange({
                ...filters,
                statusRange: e.target.value as StatusRange,
                exactStatusCode: "",
              })
            }
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
          >
            <option value="all">All statuses</option>
            <option value="2xx">2xx Success</option>
            <option value="4xx">4xx Client Error</option>
            <option value="5xx">5xx Server Error</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-400 mb-1">
            Exact Status Code
          </label>
          <input
            type="number"
            min={100}
            max={599}
            value={filters.exactStatusCode}
            onChange={(e) =>
              onChange({
                ...filters,
                exactStatusCode: e.target.value,
                statusRange: e.target.value ? "all" : filters.statusRange,
              })
            }
            placeholder="e.g., 502"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-400 mb-1">
            Min Latency (ms)
          </label>
          <input
            type="number"
            min={0}
            value={filters.minLatencyMs}
            onChange={(e) =>
              onChange({ ...filters, minLatencyMs: e.target.value })
            }
            placeholder="e.g., 1000"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-400 mb-1">
            Search Path or Error
          </label>
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) =>
                onChange({ ...filters, search: e.target.value })
              }
              placeholder="/webhooks/stripe..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 pl-8 pr-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onChange({
                ...filters,
                applyTimeWindow: !filters.applyTimeWindow,
              })
            }
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-mono transition-colors ${
              filters.applyTimeWindow
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                : "border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200"
            }`}
          >
            <Filter className="h-3 w-3" />
            {filters.applyTimeWindow
              ? `Window: Last ${timeWindow}`
              : `Window: All time (click to apply ${timeWindow})`}
          </button>

          {hasActiveFilters ? (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
            >
              <X className="h-3 w-3" />
              Clear filters
            </button>
          ) : null}
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
          />
          Refresh
        </button>
      </div>
    </div>
  );
}
