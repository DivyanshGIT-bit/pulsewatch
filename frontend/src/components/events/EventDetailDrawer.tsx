import { useEffect, useState } from "react";
import { AlertTriangle, Check, Copy, RotateCw, Send, X } from "lucide-react";
import { getEvent, replayEvent } from "../../api/events";
import type { EventLog, EventReplayResult, Source } from "../../types/api";

interface EventDetailDrawerProps {
  event: EventLog | null;
  source?: Source;
  onClose: () => void;
}

function formatJson(value: unknown): string {
  if (value === null || value === undefined) {
    return "null";
  }
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function EventDetailDrawer({
  event,
  source,
  onClose,
}: EventDetailDrawerProps) {
  const [detailedEvent, setDetailedEvent] = useState<EventLog | null>(event);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [copiedSection, setCopiedSection] = useState<string | null>(null);
  const [replaying, setReplaying] = useState(false);
  const [replayResult, setReplayResult] = useState<EventReplayResult | null>(
    null
  );
  const [replayError, setReplayError] = useState<string | null>(null);

  useEffect(() => {
    setDetailedEvent(event);
    setReplayResult(null);
    setReplayError(null);
    setReplaying(false);
    if (!event) return;

    let cancelled = false;
    setLoadingDetail(true);
    void getEvent(event.id)
      .then((fresh) => {
        if (!cancelled) setDetailedEvent(fresh);
      })
      .catch(() => {
        // Keep the row snapshot already passed in if background fetch fails
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [event]);

  useEffect(() => {
    if (!event) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [event, onClose]);

  if (!event || !detailedEvent) return null;

  const copyJson = async (section: string, data: unknown) => {
    try {
      await navigator.clipboard.writeText(formatJson(data));
      setCopiedSection(section);
      window.setTimeout(() => {
        setCopiedSection((prev) => (prev === section ? null : prev));
      }, 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleReplay = async () => {
    setReplaying(true);
    setReplayError(null);
    try {
      const result = await replayEvent(detailedEvent.id);
      setReplayResult(result);
    } catch (err) {
      setReplayResult(null);
      setReplayError(
        err instanceof Error ? err.message : "Failed to replay webhook event"
      );
    } finally {
      setReplaying(false);
    }
  };

  const latencyThreshold = source?.latency_threshold_ms ?? 1000;
  const isSlow = detailedEvent.latency_ms >= latencyThreshold;
  const isError = detailedEvent.status_code >= 400;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className="relative z-10 w-full max-w-2xl bg-slate-950 border-l border-slate-800 h-full flex flex-col shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Event Details"
      >
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-slate-200">
                {detailedEvent.method}
              </span>
              <span
                className={`rounded border px-2 py-0.5 font-mono text-xs font-semibold ${
                  detailedEvent.status_code >= 500
                    ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
                    : isError
                      ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                      : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                }`}
              >
                {detailedEvent.status_code}
              </span>
              {loadingDetail ? (
                <span className="text-[11px] text-slate-500">Syncing...</span>
              ) : null}
            </div>
            <div className="mt-1.5 font-mono text-sm text-slate-100 break-all">
              {detailedEvent.path}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleReplay()}
              disabled={replaying}
              title={
                source?.target_url
                  ? `Replay to ${source.target_url}`
                  : "Replay webhook to configured target_url"
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-3 py-1.5 text-xs font-medium text-white transition-colors"
            >
              {replaying ? (
                <RotateCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              {replaying ? "Replaying..." : "Replay Webhook"}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
              aria-label="Close event drawer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {replayError ? (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 space-y-1">
              <div className="text-xs font-semibold text-rose-300">
                Replay Unavailable
              </div>
              <p className="text-xs text-rose-200">{replayError}</p>
            </div>
          ) : null}

          {replayResult ? (
            <div className="rounded-xl border border-slate-700 bg-slate-900/90 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-200">
                  Replay Result
                </div>
                <div className="flex items-center gap-2 font-mono text-xs">
                  <span
                    className={`rounded border px-2 py-0.5 font-semibold ${
                      replayResult.status_code !== null &&
                      replayResult.status_code < 400
                        ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                        : "border-rose-500/35 bg-rose-500/15 text-rose-300"
                    }`}
                  >
                    {replayResult.status_code !== null
                      ? `HTTP ${replayResult.status_code}`
                      : "Request Failed"}
                  </span>
                  <span className="text-slate-300">
                    {replayResult.latency_ms} ms
                  </span>
                </div>
              </div>

              <div className="text-[11px] font-mono text-slate-400 break-all">
                Target: {replayResult.target_url}
              </div>

              {replayResult.error_message ? (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 font-mono text-xs text-rose-200">
                  {replayResult.error_message}
                </div>
              ) : null}

              {replayResult.response_body_preview ? (
                <pre className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-40">
                  {replayResult.response_body_preview}
                </pre>
              ) : null}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-xs">
            <div>
              <div className="text-slate-500 mb-0.5">Event ID</div>
              <div className="font-mono text-slate-200 break-all">
                {detailedEvent.id}
              </div>
            </div>
            <div>
              <div className="text-slate-500 mb-0.5">Source</div>
              <div className="text-slate-200 font-medium">
                {source ? source.name : detailedEvent.source_id}
              </div>
            </div>
            <div>
              <div className="text-slate-500 mb-0.5">Latency</div>
              <div
                className={`font-mono font-semibold ${
                  isSlow ? "text-amber-300" : "text-slate-200"
                }`}
              >
                {detailedEvent.latency_ms} ms
                {isSlow ? ` (threshold: ${latencyThreshold} ms)` : ""}
              </div>
            </div>
            <div>
              <div className="text-slate-500 mb-0.5">Timestamp (UTC)</div>
              <div className="font-mono text-slate-200">
                {new Date(detailedEvent.created_at).toISOString()}
              </div>
            </div>
          </div>

          {detailedEvent.error_message ? (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-rose-300">
                <AlertTriangle className="h-4 w-4" />
                Error Message
              </div>
              <p className="font-mono text-xs text-rose-200 whitespace-pre-wrap break-words">
                {detailedEvent.error_message}
              </p>
            </div>
          ) : null}

          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Headers (JSONB)
              </h4>
              <button
                type="button"
                onClick={() => void copyJson("headers", detailedEvent.headers)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-[11px] text-slate-300"
              >
                {copiedSection === "headers" ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy JSON
                  </>
                )}
              </button>
            </div>
            <pre className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 text-xs font-mono text-slate-200 overflow-x-auto leading-relaxed">
              {formatJson(detailedEvent.headers)}
            </pre>
          </section>

          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Payload (JSONB)
              </h4>
              <button
                type="button"
                onClick={() => void copyJson("payload", detailedEvent.payload)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-[11px] text-slate-300"
              >
                {copiedSection === "payload" ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy JSON
                  </>
                )}
              </button>
            </div>
            <pre className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 text-xs font-mono text-emerald-200/90 overflow-x-auto leading-relaxed">
              {detailedEvent.payload === null ||
              detailedEvent.payload === undefined
                ? "// No payload captured"
                : formatJson(detailedEvent.payload)}
            </pre>
          </section>
        </div>
      </aside>
    </div>
  );
}
