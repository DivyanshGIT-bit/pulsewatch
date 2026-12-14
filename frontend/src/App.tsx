import { useState } from "react";
import { Phase2Placeholder } from "./components/common/Phase2Placeholder";
import { Sidebar } from "./components/layout/Sidebar";
import { TopBar } from "./components/layout/TopBar";
import { EventsPage } from "./pages/EventsPage";
import { SourcesPage } from "./pages/SourcesPage";
import type { NavPage, TimeWindow } from "./types/api";

export default function App() {
  const [activePage, setActivePage] = useState<NavPage>("events");
  const [timeWindow, setTimeWindow] = useState<TimeWindow>("24h");
  const [eventSourceFilter, setEventSourceFilter] = useState<string>("");

  const handleInspectSourceEvents = (sourceId: string) => {
    setEventSourceFilter(sourceId);
    setActivePage("events");
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">
      <Sidebar activePage={activePage} onNavigate={setActivePage} />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activePage={activePage}
          timeWindow={timeWindow}
          onTimeWindowChange={setTimeWindow}
        />

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
          {activePage === "events" ? (
            <EventsPage
              timeWindow={timeWindow}
              initialSourceId={eventSourceFilter}
            />
          ) : null}

          {activePage === "sources" ? (
            <SourcesPage onSelectSourceEvents={handleInspectSourceEvents} />
          ) : null}

          {activePage === "overview" ? (
            <Phase2Placeholder
              title="Observability Overview"
              description="Phase 2 will introduce live KPI aggregates, error-rate and p95 latency timeseries charts, and an SSE stream for real-time telemetry updates."
              features={[
                "Global & per-source request volume, error %, and p50/p95 latency cards",
                "Time-bucketed latency and error-rate charts synced with the TopBar window",
                "Real-time Server-Sent Events (SSE) event ticker",
              ]}
              onNavigate={setActivePage}
            />
          ) : null}

          {activePage === "incidents" ? (
            <Phase2Placeholder
              title="Incident Triage Console"
              description="Phase 2 will add rolling-window threshold evaluation, automated incident creation, correlated failure logs, and manual triage workflows."
              features={[
                "Automated open incident creation when error % or latency thresholds breach",
                "Manual triage transitions (open → acknowledged → resolved) with notes",
                "One-click webhook event replay against source target_url",
              ]}
              onNavigate={setActivePage}
            />
          ) : null}
        </main>
      </div>
    </div>
  );
}
