import { useEffect, useRef, useState } from "react";
import { API_BASE_URL } from "../api/client";
import type { IncidentRead } from "../types/api";

export interface StreamEventPayload {
  id: string;
  source_id: string;
  source_name?: string;
  method: string;
  path: string;
  status_code: number;
  latency_ms: number;
  error_message: string | null;
  created_at: string;
}

interface UseEventStreamOptions {
  enabled?: boolean;
  onEventIngested?: (event: StreamEventPayload) => void;
  onIncidentCreated?: (incident: IncidentRead) => void;
  onIncidentUpdated?: (incident: IncidentRead) => void;
}

export function useEventStream({
  enabled = true,
  onEventIngested,
  onIncidentCreated,
  onIncidentUpdated,
}: UseEventStreamOptions) {
  const [connected, setConnected] = useState(false);

  const eventHandlerRef = useRef(onEventIngested);
  const incidentCreatedRef = useRef(onIncidentCreated);
  const incidentUpdatedRef = useRef(onIncidentUpdated);

  eventHandlerRef.current = onEventIngested;
  incidentCreatedRef.current = onIncidentCreated;
  incidentUpdatedRef.current = onIncidentUpdated;

  useEffect(() => {
    if (!enabled) {
      setConnected(false);
      return;
    }

    const source = new EventSource(`${API_BASE_URL}/api/v1/stream/events`);

    const handleConnected = () => {
      setConnected(true);
    };

    const handleOpen = () => {
      setConnected(true);
    };

    const handleError = () => {
      // Browser EventSource automatically attempts reconnects
      setConnected(false);
    };

    const handleEventIngested = (msg: MessageEvent<string>) => {
      try {
        const parsed = JSON.parse(msg.data) as StreamEventPayload;
        eventHandlerRef.current?.(parsed);
      } catch {
        // Ignore malformed SSE payload
      }
    };

    const handleIncidentCreated = (msg: MessageEvent<string>) => {
      try {
        const parsed = JSON.parse(msg.data) as IncidentRead;
        incidentCreatedRef.current?.(parsed);
      } catch {
        // Ignore malformed SSE payload
      }
    };

    const handleIncidentUpdated = (msg: MessageEvent<string>) => {
      try {
        const parsed = JSON.parse(msg.data) as IncidentRead;
        incidentUpdatedRef.current?.(parsed);
      } catch {
        // Ignore malformed SSE payload
      }
    };

    source.addEventListener("open", handleOpen);
    source.addEventListener("error", handleError);
    source.addEventListener("connected", handleConnected);
    source.addEventListener("event_ingested", handleEventIngested as EventListener);
    source.addEventListener(
      "incident_created",
      handleIncidentCreated as EventListener
    );
    source.addEventListener(
      "incident_updated",
      handleIncidentUpdated as EventListener
    );

    return () => {
      setConnected(false);
      source.removeEventListener("open", handleOpen);
      source.removeEventListener("error", handleError);
      source.removeEventListener("connected", handleConnected);
      source.removeEventListener(
        "event_ingested",
        handleEventIngested as EventListener
      );
      source.removeEventListener(
        "incident_created",
        handleIncidentCreated as EventListener
      );
      source.removeEventListener(
        "incident_updated",
        handleIncidentUpdated as EventListener
      );
      source.close();
    };
  }, [enabled]);

  return { connected };
}
