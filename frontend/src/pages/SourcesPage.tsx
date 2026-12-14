import { useCallback, useEffect, useState } from "react";
import { Database, Plus, RefreshCw } from "lucide-react";
import { createSource, deleteSource, listSources, updateSource } from "../api/sources";
import { SourceFormModal } from "../components/sources/SourceFormModal";
import { SourceList } from "../components/sources/SourceList";
import type { Source, SourceCreate, SourceUpdate } from "../types/api";

interface SourcesPageProps {
  onSelectSourceEvents: (sourceId: string) => void;
}

export function SourcesPage({ onSelectSourceEvents }: SourcesPageProps) {
  const [sources, setSources] = useState<Source[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSource, setEditingSource] = useState<Source | null>(null);

  const loadSources = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listSources();
      setSources(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sources");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSources();
  }, [loadSources]);

  const handleCreate = async (payload: SourceCreate) => {
    const created = await createSource(payload);
    setSources((prev) => [created, ...prev]);
  };

  const handleUpdate = async (sourceId: string, payload: SourceUpdate) => {
    const updated = await updateSource(sourceId, payload);
    setSources((prev) =>
      prev.map((item) => (item.id === sourceId ? updated : item))
    );
  };

  const handleDelete = async (sourceId: string) => {
    setError(null);
    try {
      await deleteSource(sourceId);
      setSources((prev) => prev.filter((item) => item.id !== sourceId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete source");
    }
  };

  const openCreateModal = () => {
    setEditingSource(null);
    setModalOpen(true);
  };

  const openEditModal = (source: Source) => {
    setEditingSource(source);
    setModalOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">
            Monitored Sources
          </h2>
          <p className="text-sm text-slate-400">
            Register APIs and webhook pipelines, copy ingestion keys, and tune alert thresholds.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadSources()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-medium text-white transition-colors"
          >
            <Plus className="h-4 w-4" />
            New Source
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      ) : null}

      {loading && sources.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
          Loading monitored sources...
        </div>
      ) : sources.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-12 text-center space-y-3">
          <div className="mx-auto h-10 w-10 rounded-full bg-slate-800 flex items-center justify-center text-slate-400">
            <Database className="h-5 w-5" />
          </div>
          <div className="text-sm font-medium text-slate-200">
            No sources registered yet
          </div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Create a source to generate an ingestion key, or run the simulator to automatically register a demo source.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-medium text-white transition-colors"
          >
            <Plus className="h-4 w-4" />
            Register First Source
          </button>
        </div>
      ) : (
        <SourceList
          sources={sources}
          onEdit={openEditModal}
          onDelete={handleDelete}
          onInspectEvents={onSelectSourceEvents}
        />
      )}

      <SourceFormModal
        isOpen={modalOpen}
        editingSource={editingSource}
        onClose={() => setModalOpen(false)}
        onCreate={handleCreate}
        onUpdate={handleUpdate}
      />
    </div>
  );
}
