import { useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Pencil,
  Terminal,
  Trash2,
} from "lucide-react";
import { API_BASE_URL } from "../../api/client";
import type { Source } from "../../types/api";

interface SourceListProps {
  sources: Source[];
  onEdit: (source: Source) => void;
  onDelete: (sourceId: string) => Promise<void>;
  onInspectEvents: (sourceId: string) => void;
}

export function SourceList({
  sources,
  onEdit,
  onDelete,
  onInspectEvents,
}: SourceListProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const copyText = async (tokenId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(tokenId);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === tokenId ? null : prev));
      }, 1800);
    } catch {
      // Clipboard API unavailable in non-secure context; silently ignore
    }
  };

  const handleConfirmDelete = async (sourceId: string) => {
    setDeletingId(sourceId);
    try {
      await onDelete(sourceId);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {sources.map((source) => {
        const ingestUrl = `${API_BASE_URL}/api/v1/ingest/${source.source_key}`;
        const curlSnippet = `curl -X POST "${ingestUrl}" -H "Content-Type: application/json" -d '{"method":"POST","path":"/webhooks/test","status_code":200,"latency_ms":120,"headers":{},"payload":{"ok":true}}'`;
        const isConfirming = confirmDeleteId === source.id;
        const isDeleting = deletingId === source.id;

        return (
          <div
            key={source.id}
            className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-4 hover:border-slate-700/80 transition-colors"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h3 className="text-base font-semibold text-slate-100">
                    {source.name}
                  </h3>
                  <span className="rounded-md bg-slate-800 border border-slate-700 px-2 py-0.5 text-[11px] font-mono text-slate-300">
                    Err &gt; {source.error_threshold_pct}%
                  </span>
                  <span className="rounded-md bg-slate-800 border border-slate-700 px-2 py-0.5 text-[11px] font-mono text-slate-300">
                    Latency &gt; {source.latency_threshold_ms} ms
                  </span>
                </div>
                <div className="text-xs text-slate-400 flex items-center gap-2 flex-wrap">
                  <span className="text-slate-500">Target URL:</span>
                  {source.target_url ? (
                    <span className="font-mono text-slate-300 inline-flex items-center gap-1 break-all">
                      {source.target_url}
                      <ExternalLink className="h-3 w-3 text-slate-500 shrink-0" />
                    </span>
                  ) : (
                    <span className="text-slate-500 italic">Not configured</span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onInspectEvents(source.id)}
                  className="rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors"
                >
                  View Events
                </button>
                <button
                  type="button"
                  onClick={() => onEdit(source)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </button>

                {isConfirming ? (
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1">
                    <span className="text-xs text-rose-300">Delete?</span>
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => void handleConfirmDelete(source.id)}
                      className="rounded bg-rose-600 hover:bg-rose-500 px-2 py-0.5 text-xs font-medium text-white disabled:opacity-60"
                    >
                      {isDeleting ? "..." : "Confirm"}
                    </button>
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded px-1.5 py-0.5 text-xs text-slate-300 hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(source.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:border-rose-500/50 hover:text-rose-300 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                )}
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-lg border border-slate-800 bg-slate-950/80 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-0.5">
                    Source Key
                  </div>
                  <div className="text-xs font-mono text-emerald-300 truncate">
                    {source.source_key}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void copyText(`key-${source.id}`, source.source_key)
                  }
                  className="shrink-0 inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-xs text-slate-200 transition-colors"
                >
                  {copiedId === `key-${source.id}` ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-950/80 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-0.5 flex items-center gap-1">
                    <Terminal className="h-3 w-3" />
                    Ingest Endpoint (POST)
                  </div>
                  <div className="text-xs font-mono text-slate-300 truncate">
                    {ingestUrl}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void copyText(`url-${source.id}`, ingestUrl)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-xs text-slate-200 transition-colors"
                  >
                    {copiedId === `url-${source.id}` ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        URL
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        URL
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(`curl-${source.id}`, curlSnippet)
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-xs text-slate-200 transition-colors"
                  >
                    {copiedId === `curl-${source.id}` ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        cURL
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        cURL
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
