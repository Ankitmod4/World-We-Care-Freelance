/**
 * Server-Sent Events for chat rooms, DMs and live comments.
 *
 * The web build uses the browser's EventSource (cookies ride along with
 * `withCredentials`). React Native has no EventSource, so `useEventStream`
 * reports `supported: false` and callers fall back to polling with
 * TanStack Query's `refetchInterval` (e.g. `supported ? false : 4000`).
 */
import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { buildUrl, type Query } from "./client";

export const sseSupported = Platform.OS === "web" && typeof globalThis.EventSource === "function";

export interface EventStreamOptions {
  /** Path like "/api/user/chatrooms/<slug>/stream". null/undefined disables. */
  path: string | null | undefined;
  query?: Query;
  /** Named events to listen for (the server's `event:` lines). "message" = unnamed frames. */
  events: readonly string[];
  onEvent: (event: string, data: unknown) => void;
}

/** Subscribes while mounted. Returns whether a live stream is in use and whether it's connected. */
export function useEventStream({ path, query, events, onEvent }: EventStreamOptions) {
  const [connected, setConnected] = useState(false);
  const handler = useRef(onEvent);
  handler.current = onEvent;
  const url = path ? buildUrl(path, query) : null;
  const eventsKey = events.join(",");

  useEffect(() => {
    if (!sseSupported || !url) return;
    const es = new globalThis.EventSource(url, { withCredentials: true });
    const listeners = eventsKey.split(",").filter(Boolean).map((name) => {
      const fn = (e: MessageEvent<string>) => {
        let data: unknown = e.data;
        try {
          data = JSON.parse(e.data);
        } catch {
          // plain-text frame
        }
        handler.current(name, data);
      };
      es.addEventListener(name, fn);
      return [name, fn] as const;
    });
    es.onopen = () => setConnected(true);
    // The browser reconnects by itself; we just reflect the state.
    es.onerror = () => setConnected(false);
    return () => {
      listeners.forEach(([name, fn]) => es.removeEventListener(name, fn));
      es.close();
      setConnected(false);
    };
  }, [url, eventsKey]);

  return { supported: sseSupported, connected };
}
