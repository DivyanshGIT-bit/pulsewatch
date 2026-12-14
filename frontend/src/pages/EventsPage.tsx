import { useCallback, useEffect, useMemo, useState } from "react";
import { listEvents } from "../api/events";
import { listSources } from "../api/sources";
import { EventDetailDrawer } from "../components/events/EventDetailDrawer";
import {
  EventFilters,
  type EventFilterState,
  type StatusRange,
} from "../components/events/EventFilters";
import { EventTable } from "../components/events/EventTable";
import type {
  EventLog,
  EventQueryParams,
  Source,
  TimeWindow,
} from "../types/api";

interface EventsPageProps {
  timeWindow: TimeWindow;
  initialSourceId?: string;
  liveTick?: number;
}

const WINDOW_MINUTES: Record<TimeWindow, number> = {
  "15m": 15,
  "1h": 60,
  "24h": 60 * 24,
  "7d": 60 * 24 * 7,
};

function statusRangeBounds(range: StatusRange): {
  min_status?: number;
  max_status?: number;
} {
  if (range === "2xx") return { min_status: 200, max_status: 299 };
  if (range === "4xx") return { min_status: 400, max_status: 499 };
  if (range === "5xx") return { min_status: 500, max_status: 599 };
  return {};
}

export function EventsPage({
  timeWindow,
  initialSourceId = "",
  liveTick = 0,
}: EventsPageProps) {
  const [sources, setSources] = useState<Source[]>([]);
  const [events, setEvents] = useState<EventLog[]>([]);
  const [total, setTotal] = useState(0);
  const [limit, setLimit] = useState(50);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<EventLog | null>(null);

  const [filters, setFilters] = useState<EventFilterState>({
    sourceId: initialSourceId,
    statusRange: "all",
    exactStatusCode: "",
    minLatencyMs: "",
    search: "",
    applyTimeWindow: false,
  });

  useEffect(() => {
    if (initialSourceId) {
      setFilters((prev) => ({ ...prev, sourceId: initialSourceId }));
      setOffset(0);
    }
  }, [initialSourceId]);

  const sourcesById = useMemo(() => {
    const map: Record<string, Source> = {};
    for (const src of sources) {
      map[src.id] = src;
    }
    return map;
  }, [sources]);

  useEffect(() => {
    void listSources()
      .then(setSources)
      .catch(() => {
        // Non-fatal: table still works with source_id fallback
      });
  }, []);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError(null);

    const params: EventQueryParams = {
      limit,
      offset,
    };

    if (filters.sourceId) {
      params.source_id = filters.sourceId;
    }

    const parsedStatus = Number.parseInt(filters.exactStatusCode, 10);
    if (!Number.isNaN(parsedStatus) && parsedStatus >= 100 && parsedStatus <= 599) {
      params.status_code = parsedStatus;
    } else {
      const bounds = statusRangeBounds(filters.statusRange);
      params.min_status = bounds.min_status;
      params.max_status = bounds.max_status;
    }

    const parsedLatency = Number.parseInt(filters.minLatencyMs, 10);
    if (!Number.isNaN(parsedLatency) && parsedLatency >= 0) {
      params.min_latency_ms = parsedLatency;
    }

    if (filters.search.trim()) {
      params.search = filters.search.trim();
    }

    if (filters.applyTimeWindow) {
      const fromDate = new Date(
        Date.now() - WINDOW_MINUTES[timeWindow] * 60 * 1000
      );
      params.from = fromDate.toISOString();
    }

    try {
      const data = await listEvents(params);
      setEvents(data.items);
      setTotal(data.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load events");
    } finally {
      setLoading(false);
    }
  }, [filters, limit, offset, timeWindow]);

  useEffect(() => {
    const delay = liveTick === 0 ? 150 : 400;
    const timer = window.setTimeout(() => {
      void loadEvents();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [loadEvents, liveTick]);

  const handleFilterChange = (next: EventFilterState) => {
    setFilters(next);
    setOffset(0);
  };

  const handleReset = () => {
    setFilters({
      sourceId: "",
      statusRange: "all",
      exactStatusCode: "",
      minLatencyMs: "",
      search: "",
      applyTimeWindow: false,
    });
    setOffset(0);
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-100">
          Event Explorer
        </h2>
        <p className="text-sm text-slate-400">
          Filter ingested API and webhook deliveries, inspect JSON headers and payloads, and spot slow responses.
        </p>
      </div>

      <EventFilters
        filters={filters}
        sources={sources}
        timeWindow={timeWindow}
        loading={loading}
        onChange={handleFilterChange}
        onReset={handleReset}
        onRefresh={() => void loadEvents()}
      />

      {error ? (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      ) : null}

      <EventTable
        events={events}
        sourcesById={sourcesById}
        selectedEventId={selectedEvent?.id ?? null}
        total={total}
        limit={limit}
        offset={offset}
        loading={loading}
        onSelectEvent={setSelectedEvent}
        onPageChange={setOffset}
        onLimitChange={(nextLimit) => {
          setLimit(nextLimit);
          setOffset(0);
        }}
      />

      <EventDetailDrawer
        event={selectedEvent}
        source={selectedEvent ? sourcesById[selectedEvent.source_id] : undefined}
        onClose={() => setSelectedEvent(null)}
      />
    </div>
  );
}
