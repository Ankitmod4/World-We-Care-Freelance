import { useEffect } from "react";
import { Platform } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { buildUrl } from "@/lib/api";
import type { AdminCore } from "@/types/api-types";
import { adminNotificationsApi } from "../api/admin-core-api";
import { adminKey, useAdminQuery } from "./use-admin";

const BELL_KEY = adminKey("bell");

/**
 * The admin bell. On the web it listens to the SSE stream
 * (GET /api/admin/notifications/stream, `event: bell` with { unread, items })
 * and keeps a slow poll as a safety net. Native has no built-in EventSource,
 * so it polls every 20 s — the same cadence as the web console's badge.
 */
export function useAdminBell() {
  const qc = useQueryClient();
  const hasSse = Platform.OS === "web" && typeof globalThis.EventSource === "function";
  const q = useAdminQuery(BELL_KEY, adminNotificationsApi.list, true, hasSse ? 60_000 : 20_000);

  useEffect(() => {
    if (!hasSse) return;
    const es = new globalThis.EventSource(buildUrl(adminNotificationsApi.streamPath), { withCredentials: true });
    const onBell = (e: MessageEvent<string>) => {
      try {
        const data = JSON.parse(e.data) as AdminCore.AdminBellPayload;
        qc.setQueryData(BELL_KEY, data);
      } catch {
        // Ignore malformed frames; the poll catches up.
      }
    };
    es.addEventListener("bell", onBell);
    // The browser reconnects on its own; a 401 before the stream opens just ends it.
    return () => {
      es.removeEventListener("bell", onBell);
      es.close();
    };
  }, [hasSse, qc]);

  return q;
}
