import { useCallback, useEffect, useState } from "react";
import { Clock, RefreshCw } from "lucide-react";
import { fetchHealth } from "../../api/client";
import type { NavPage, TimeWindow } from "../../types/api";

interface TopBarProps {
  activePage: NavPage;
  timeWindow: TimeWindow;
  streamConnected: boolean;
  onTimeWindowChange: (window: TimeWindow) => void;
}

const TIME_WINDOWS: TimeWindow[] = ["15m", "1h", "24h", "7d"];

const PAGE_TITLES: Record<NavPage, string> = {
  overview: "Overview",
  events: "Event Explorer",
  incidents: "Incident Triage",
  sources: "Sources",
};

type HealthState =
  | { status: "checking" }
  | { status: "healthy"; database: string }
  | { status: "unhealthy"; message: string };

export function TopBar({
  activePage,
  timeWindow,
  streamConnected,
  onTimeWindowChange,
}: TopBarProps) {
  const [health, setHealth] = useState<HealthState>({ status: "checking" });

  const checkHealth = useCallback(async () => {
    try {
      const res = await fetchHealth();
      if (res.status === "ok" && res.database === "ok") {
        setHealth({ status: "healthy", database: res.database });
      } else {
        setHealth({ status: "unhealthy", message: "Degraded" });
      }
    } catch {
      setHealth({ status: "unhealthy", message: "Backend offline" });
    }
  }, []);

  useEffect(() => {
    void checkHealth();
    const timer = window.setInterval(() => {
      void checkHealth();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [checkHealth]);

  return (
    <header className="h-14 shrink-0 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <h1 className="text-base font-semibold tracking-tight text-slate-100">
          PulseWatch
        </h1>
        <span className="text-slate-700">/</span>
        <span className="text-sm text-slate-400 truncate">
          {PAGE_TITLES[activePage]}
        </span>
      </div>

      <div className="flex items-center gap-3">
        <div
          title={
            streamConnected
              ? "SSE live stream connected"
              : "SSE stream reconnecting"
          }
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-mono ${
            streamConnected
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              : "border-slate-800 bg-slate-900 text-slate-500"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              streamConnected ? "bg-emerald-400 animate-pulse" : "bg-slate-600"
            }`}
          />
          {streamConnected ? "SSE Live" : "SSE Offline"}
        </div>

        <div
          className="inline-flex items-center rounded-lg border border-slate-800 bg-slate-900 p-0.5"
          role="group"
          aria-label="Time Window"
        >
          <span className="px-2 text-slate-500 flex items-center">
            <Clock className="h-3.5 w-3.5" />
          </span>
          {TIME_WINDOWS.map((win) => {
            const active = timeWindow === win;
            return (
              <button
                key={win}
                type="button"
                onClick={() => onTimeWindowChange(win)}
                className={`px-2.5 py-1 text-xs font-mono rounded-md transition-colors ${
                  active
                    ? "bg-slate-800 text-emerald-400 font-semibold shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {win}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => void checkHealth()}
          title="Click to re-check backend /health"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium hover:border-slate-700 transition-colors"
        >
          {health.status === "checking" && (
            <>
              <RefreshCw className="h-3 w-3 text-slate-400 animate-spin" />
              <span className="text-slate-400">Checking API...</span>
            </>
          )}
          {health.status === "healthy" && (
            <>
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]" />
              <span className="text-emerald-300">API &amp; DB Healthy</span>
            </>
          )}
          {health.status === "unhealthy" && (
            <>
              <span className="h-2 w-2 rounded-full bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.7)]" />
              <span className="text-rose-300">{health.message}</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
}
