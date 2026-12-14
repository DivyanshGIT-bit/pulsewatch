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
