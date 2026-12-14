import type { Source, SourceCreate, SourceUpdate } from "../types/api";
import { apiFetch } from "./client";

export function listSources(): Promise<Source[]> {
  return apiFetch<Source[]>("/api/v1/sources");
}

export function getSource(sourceId: string): Promise<Source> {
  return apiFetch<Source>(`/api/v1/sources/${encodeURIComponent(sourceId)}`);
}

export function createSource(payload: SourceCreate): Promise<Source> {
  return apiFetch<Source>("/api/v1/sources", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateSource(
  sourceId: string,
  payload: SourceUpdate
): Promise<Source> {
  return apiFetch<Source>(`/api/v1/sources/${encodeURIComponent(sourceId)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteSource(sourceId: string): Promise<void> {
  return apiFetch<void>(`/api/v1/sources/${encodeURIComponent(sourceId)}`, {
    method: "DELETE",
  });
}
