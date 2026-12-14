import type {
  OverviewMetrics,
  TimeseriesResponse,
  TimeWindow,
} from "../types/api";
import { apiFetch, buildQueryString } from "./client";

export function getOverviewMetrics(
  params: { window?: TimeWindow; source_id?: string } = {}
): Promise<OverviewMetrics> {
  const query = buildQueryString({
    window: params.window,
    source_id: params.source_id,
  });
  return apiFetch<OverviewMetrics>(`/api/v1/metrics/overview${query}`);
}

export function getTimeseriesMetrics(
  params: { window?: TimeWindow; source_id?: string; bucket?: string } = {}
): Promise<TimeseriesResponse> {
  const query = buildQueryString({
    window: params.window,
    source_id: params.source_id,
    bucket: params.bucket,
  });
  return apiFetch<TimeseriesResponse>(`/api/v1/metrics/timeseries${query}`);
}
