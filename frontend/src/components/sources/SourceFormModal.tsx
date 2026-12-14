import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { Source, SourceCreate, SourceUpdate } from "../../types/api";

interface SourceFormModalProps {
  isOpen: boolean;
  editingSource: Source | null;
  onClose: () => void;
  onCreate: (payload: SourceCreate) => Promise<void>;
  onUpdate: (sourceId: string, payload: SourceUpdate) => Promise<void>;
}

export function SourceFormModal({
  isOpen,
  editingSource,
  onClose,
  onCreate,
  onUpdate,
}: SourceFormModalProps) {
  const [name, setName] = useState("");
  const [sourceKey, setSourceKey] = useState("");
  const [targetUrl, setTargetUrl] = useState("");
  const [errorThresholdPct, setErrorThresholdPct] = useState("5");
  const [latencyThresholdMs, setLatencyThresholdMs] = useState("1000");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingSource) {
      setName(editingSource.name);
      setSourceKey(editingSource.source_key);
      setTargetUrl(editingSource.target_url ?? "");
      setErrorThresholdPct(String(editingSource.error_threshold_pct));
      setLatencyThresholdMs(String(editingSource.latency_threshold_ms));
    } else {
      setName("");
      setSourceKey("");
      setTargetUrl("");
      setErrorThresholdPct("5");
      setLatencyThresholdMs("1000");
    }
    setError(null);
    setSubmitting(false);
  }, [isOpen, editingSource]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Source name is required.");
      return;
    }

    const parsedErrorPct = Number(errorThresholdPct);
    if (Number.isNaN(parsedErrorPct) || parsedErrorPct < 0 || parsedErrorPct > 100) {
      setError("Error threshold must be between 0 and 100%.");
      return;
    }

    const parsedLatencyMs = Number.parseInt(latencyThresholdMs, 10);
    if (Number.isNaN(parsedLatencyMs) || parsedLatencyMs < 1) {
      setError("Latency threshold must be at least 1 ms.");
      return;
    }

    const cleanTargetUrl = targetUrl.trim() || null;

    setSubmitting(true);
    try {
      if (editingSource) {
        await onUpdate(editingSource.id, {
          name: trimmedName,
          target_url: cleanTargetUrl,
          error_threshold_pct: parsedErrorPct,
          latency_threshold_ms: parsedLatencyMs,
        });
      } else {
        await onCreate({
          name: trimmedName,
          source_key: sourceKey.trim() || null,
          target_url: cleanTargetUrl,
          error_threshold_pct: parsedErrorPct,
          latency_threshold_ms: parsedLatencyMs,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save source");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div
        className="w-full max-w-lg rounded-xl border border-slate-800 bg-slate-900 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="source-modal-title"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <h3
            id="source-modal-title"
            className="text-base font-semibold text-slate-100"
          >
            {editingSource ? "Edit Source" : "Register Monitored Source"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 p-1 rounded-lg hover:bg-slate-800"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
          {error ? (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          ) : null}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Source Name <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Stripe Billing Webhooks"
              maxLength={120}
              required
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {!editingSource ? (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Source Key{" "}
                <span className="text-slate-500 font-normal">
                  (optional — auto-generated if left blank)
                </span>
              </label>
              <input
                type="text"
                value={sourceKey}
                onChange={(e) => setSourceKey(e.target.value)}
                placeholder="e.g., stripe-prod-webhooks"
                maxLength={64}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Source Key (immutable)
              </label>
              <input
                type="text"
                value={sourceKey}
                disabled
                className="w-full rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-sm font-mono text-slate-400 cursor-not-allowed"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Target Replay URL{" "}
              <span className="text-slate-500 font-normal">(optional)</span>
            </label>
            <input
              type="url"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder="https://api.example.com/webhooks/receive"
              maxLength={2048}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Error Threshold (%)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={errorThresholdPct}
                onChange={(e) => setErrorThresholdPct(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Latency Threshold (ms)
              </label>
              <input
                type="number"
                step="1"
                min="1"
                value={latencyThresholdMs}
                onChange={(e) => setLatencyThresholdMs(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-4 py-2 text-xs font-medium text-slate-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 py-2 text-xs font-medium text-white transition-colors"
            >
              {submitting
                ? "Saving..."
                : editingSource
                  ? "Save Changes"
                  : "Create Source"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
