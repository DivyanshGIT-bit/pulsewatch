import {
  Activity,
  AlertTriangle,
  Database,
  LayoutDashboard,
  Radio,
} from "lucide-react";
import type { NavPage } from "../../types/api";

interface SidebarProps {
  activePage: NavPage;
  openIncidentsCount: number;
  onNavigate: (page: NavPage) => void;
}

interface NavItem {
  id: NavPage;
  label: string;
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItem[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "events", label: "Events", icon: Activity },
  { id: "incidents", label: "Incidents", icon: AlertTriangle },
  { id: "sources", label: "Sources", icon: Database },
];

export function Sidebar({
  activePage,
  openIncidentsCount,
  onNavigate,
}: SidebarProps) {
  return (
    <aside className="w-60 shrink-0 border-r border-slate-800/80 bg-slate-950 flex flex-col">
      <div className="h-14 px-4 flex items-center gap-2.5 border-b border-slate-800/80">
        <div className="h-8 w-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
          <Radio className="h-4 w-4" />
        </div>
        <div>
          <div className="text-sm font-semibold tracking-tight text-slate-100">
            PulseWatch
          </div>
          <div className="text-[11px] font-mono text-slate-500">
            v0.2 · Observability
          </div>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1" aria-label="Primary Navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          const showIncidentCount =
            item.id === "incidents" && openIncidentsCount > 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? "bg-slate-800/90 text-slate-100 border border-slate-700/80 shadow-sm"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-900 border border-transparent"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon
                  className={`h-4 w-4 ${
                    isActive ? "text-emerald-400" : "text-slate-500"
                  }`}
                />
                <span>{item.label}</span>
              </span>
              {showIncidentCount ? (
                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/35">
                  {openIncidentsCount}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-800/80">
        <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-3 text-xs text-slate-400 space-y-1">
          <div className="font-medium text-slate-300">Telemetry Console</div>
          <p className="text-[11px] leading-relaxed text-slate-500">
            Monitor p95 latency, inspect webhook payloads, triage incidents, and replay events.
          </p>
        </div>
      </div>
    </aside>
  );
}
