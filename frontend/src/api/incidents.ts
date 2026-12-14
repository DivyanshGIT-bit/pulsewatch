import type {
  IncidentDetail,
  IncidentEvaluateResponse,
  IncidentListResponse,
  IncidentRead,
  IncidentStatus,
  IncidentUpdate,
} from "../types/api";
import { apiFetch, buildQueryString } from "./client";

export interface IncidentQueryParams {
  source_id?: string;
  status?: IncidentStatus;
  limit?: number;
  offset?: number;
}

export function listIncidents(
  params: IncidentQueryParams = {}
): Promise<IncidentListResponse> {
  const query = buildQueryString({
    source_id: params.source_id,
    status: params.status,
    limit: params.limit,
    offset: params.offset,
  });
  return apiFetch<IncidentListResponse>(`/api/v1/incidents${query}`);
}

export function getIncident(incidentId: string): Promise<IncidentDetail> {
  return apiFetch<IncidentDetail>(
    `/api/v1/incidents/${encodeURIComponent(incidentId)}`
  );
}

export function updateIncident(
  incidentId: string,
  payload: IncidentUpdate
): Promise<IncidentRead> {
  return apiFetch<IncidentRead>(
    `/api/v1/incidents/${encodeURIComponent(incidentId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
}

export function evaluateIncidents(): Promise<IncidentEvaluateResponse> {
  return apiFetch<IncidentEvaluateResponse>("/api/v1/incidents/evaluate", {
    method: "POST",
  });
}
