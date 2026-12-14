import type {
  EventListResponse,
  EventLog,
  EventQueryParams,
  EventReplayResult,
} from "../types/api";
import { apiFetch, buildQueryString } from "./client";

export function listEvents(
  params: EventQueryParams = {}
): Promise<EventListResponse> {
  const query = buildQueryString({
    source_id: params.source_id,
    status_code: params.status_code,
    min_status: params.min_status,
    max_status: params.max_status,
    min_latency_ms: params.min_latency_ms,
    search: params.search,
    from: params.from,
    to: params.to,
    limit: params.limit,
    offset: params.offset,
  });
  return apiFetch<EventListResponse>(`/api/v1/events${query}`);
}

export function getEvent(eventId: string): Promise<EventLog> {
  return apiFetch<EventLog>(`/api/v1/events/${encodeURIComponent(eventId)}`);
}

export function replayEvent(eventId: string): Promise<EventReplayResult> {
  return apiFetch<EventReplayResult>(
    `/api/v1/events/${encodeURIComponent(eventId)}/replay`,
    { method: "POST" }
  );
}
