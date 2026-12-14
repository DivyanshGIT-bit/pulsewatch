export type NavPage = "overview" | "events" | "incidents" | "sources";

export type TimeWindow = "15m" | "1h" | "24h" | "7d";

export interface HealthStatus {
  status: string;
  database: string;
}

export interface Source {
  id: string;
  name: string;
  source_key: string;
  target_url: string | null;
  error_threshold_pct: number;
  latency_threshold_ms: number;
  created_at: string;
}

export interface SourceCreate {
  name: string;
  source_key?: string | null;
  target_url?: string | null;
  error_threshold_pct?: number;
  latency_threshold_ms?: number;
}

export interface SourceUpdate {
  name?: string;
  target_url?: string | null;
  error_threshold_pct?: number;
  latency_threshold_ms?: number;
}

export interface EventLog {
  id: string;
  source_id: string;
  method: string;
  path: string;
  status_code: number;
  latency_ms: number;
  headers: Record<string, unknown>;
  payload: unknown;
  error_message: string | null;
  created_at: string;
}

export interface EventListResponse {
  items: EventLog[];
  total: number;
  limit: number;
  offset: number;
}

export interface EventQueryParams {
  source_id?: string;
  status_code?: number;
  min_status?: number;
  max_status?: number;
  min_latency_ms?: number;
  search?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

export interface EventReplayResult {
  event_id: string;
  target_url: string;
  status_code: number | null;
  latency_ms: number;
  response_body_preview: string | null;
  error_message: string | null;
  replayed_at: string;
}

export type IncidentStatus = "open" | "acknowledged" | "resolved";

export interface IncidentRead {
  id: string;
  source_id: string;
  source_name: string | null;
  status: IncidentStatus;
  title: string;
  summary: string | null;
  trigger_reason: string;
  event_count: number;
  started_at: string;
  resolved_at: string | null;
}

export interface IncidentDetail extends IncidentRead {
  correlated_events: EventLog[];
}

export interface IncidentUpdate {
  status?: IncidentStatus;
  summary?: string | null;
}

export interface IncidentListResponse {
  items: IncidentRead[];
  total: number;
  limit: number;
  offset: number;
}

export interface IncidentEvaluateResponse {
  evaluated_sources: number;
  created_incidents: number;
  updated_incidents: number;
  incidents: IncidentRead[];
}

export interface SourceMetricsBreakdown {
  source_id: string;
  source_name: string;
  total_requests: number;
  error_count: number;
  error_rate_pct: number;
  avg_latency_ms: number;
  p95_latency_ms: number;
  open_incidents: number;
}

export interface OverviewMetrics {
  window: TimeWindow;
  total_requests: number;
  error_rate_pct: number;
  avg_latency_ms: number;
  p95_latency_ms: number;
  open_incidents: number;
  per_source: SourceMetricsBreakdown[];
}

export interface TimeseriesPoint {
  bucket: string;
  requests: number;
  errors: number;
  avg_latency_ms: number;
  p95_latency_ms: number;
}

export interface TimeseriesResponse {
  window: TimeWindow;
  bucket_size: string;
  points: TimeseriesPoint[];
}
