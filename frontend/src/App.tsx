import { useCallback, useEffect, useState } from "react";
import { listIncidents } from "./api/incidents";
import { Sidebar } from "./components/layout/Sidebar";
import { TopBar } from "./components/layout/TopBar";
import { useEventStream } from "./hooks/useEventStream";
import { DashboardPage } from "./pages/DashboardPage";
import { EventsPage } from "./pages/EventsPage";
import { IncidentsPage } from "./pages/IncidentsPage";
import { SourcesPage } from "./pages/SourcesPage";
import type { NavPage, TimeWindow } from "./types/api";

export default function App() {
  const [activePage, setActivePage] = useState<NavPage>("overview");
  const [timeWindow, setTimeWindow] = useState<TimeWindow>("1h");
  const [eventSourceFilter, setEventSourceFilter] = useState<string>("");
  const [liveEventTick, setLiveEventTick] = useState(0);
  const [liveIncidentTick, setLiveIncidentTick] = useState(0);
  const [openIncidentsCount, setOpenIncidentsCount] = useState(0);

  const refreshOpenIncidentCount = useCallback(async () => {
    try {
      const res = await listIncidents({ status: "open", limit: 1 });
      setOpenIncidentsCount(res.total);
    } catch {
      // Non-fatal if backend is starting up
    }
  }, []);

  useEffect(() => {
    void refreshOpenIncidentCount();
  }, [refreshOpenIncidentCount, liveIncidentTick]);

  const { connected: streamConnected } = useEventStream({
    onEventIngested: () => {
      setLiveEventTick((t) => t + 1);
    },
    onIncidentCreated: () => {
      setLiveIncidentTick((t) => t + 1);
    },
    onIncidentUpdated: () => {
      setLiveIncidentTick((t) => t + 1);
    },
  });

  const handleInspectSourceEvents = (sourceId: string) => {
    setEventSourceFilter(sourceId);
    setActivePage("events");
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">
      <Sidebar
        activePage={activePage}
        openIncidentsCount={openIncidentsCount}
        onNavigate={setActivePage}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activePage={activePage}
          timeWindow={timeWindow}
          streamConnected={streamConnected}
          onTimeWindowChange={setTimeWindow}
        />

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
          {activePage === "overview" ? (
            <DashboardPage
              timeWindow={timeWindow}
              liveTick={liveEventTick + liveIncidentTick}
              onNavigateToIncidents={() => setActivePage("incidents")}
              onInspectSourceEvents={handleInspectSourceEvents}
            />
          ) : null}

          {activePage === "events" ? (
            <EventsPage
              timeWindow={timeWindow}
              initialSourceId={eventSourceFilter}
              liveTick={liveEventTick}
            />
          ) : null}

          {activePage === "incidents" ? (
            <IncidentsPage
              liveTick={liveIncidentTick}
              onOpenCountChange={setOpenIncidentsCount}
            />
          ) : null}

          {activePage === "sources" ? (
            <SourcesPage onSelectSourceEvents={handleInspectSourceEvents} />
          ) : null}
        </main>
      </div>
    </div>
  );
}
