import { ArrowRight, Sparkles } from "lucide-react";
import type { NavPage } from "../../types/api";

interface Phase2PlaceholderProps {
  title: string;
  description: string;
  features: string[];
  onNavigate: (page: NavPage) => void;
}

export function Phase2Placeholder({
  title,
  description,
  features,
  onNavigate,
}: Phase2PlaceholderProps) {
  return (
    <div className="max-w-2xl mx-auto mt-10 rounded-xl border border-slate-800 bg-slate-900/60 p-8 shadow-lg">
      <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-mono text-indigo-300 mb-4">
        <Sparkles className="h-3.5 w-3.5" />
        Coming in Phase 2
      </div>
      <h2 className="text-xl font-semibold text-slate-100 mb-2">{title}</h2>
      <p className="text-sm text-slate-400 mb-5 leading-relaxed">
        {description}
      </p>

      <ul className="space-y-2 mb-6 text-sm text-slate-300">
        {features.map((feat) => (
          <li key={feat} className="flex items-center gap-2.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
            <span>{feat}</span>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => onNavigate("events")}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-sm font-medium text-white transition-colors"
        >
          Open Event Explorer
          <ArrowRight className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate("sources")}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 transition-colors"
        >
          Manage Sources
        </button>
      </div>
    </div>
  );
}
