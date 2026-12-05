"use client";

/**
 * Unread messages and notifications, fetched by ONE poller for the
 * whole page.
 *
 * The bell, the header's messages icon and the phone tab bar all show
 * these counts. Each used to poll on its own, so a phone sent three
 * requests every half-minute, and kept doing it in a background tab.
 * Now they share one request pair, and it pauses while the tab is hidden
 * (it refreshes as soon as the tab comes back).
 */
import { useSyncExternalStore } from "react";

export interface UnreadCounts {
  messages: number;
  notifications: number;
}

const EVERY_MS = 30_000;
const ZERO: UnreadCounts = { messages: 0, notifications: 0 };

let counts: UnreadCounts = ZERO;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let inFlight: Promise<void> | null = null;

/** Fetch now. Pages that read or clear notifications call it so the badges follow at once. */
export function refreshUnread(): Promise<void> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    const [m, n] = await Promise.all([
      fetch("/api/user/messages/unread").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/user/notifications?limit=1").then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    const next = {
      messages: m ? (m.inbox ?? 0) + (m.requests ?? 0) : counts.messages,
      notifications: n ? (n.unread ?? 0) : counts.notifications,
    };
    if (next.messages !== counts.messages || next.notifications !== counts.notifications) {
      counts = next;
      listeners.forEach((l) => l());
    }
  })().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

/** For an optimistic change (marking one read) before the next fetch confirms it. */
export function setUnreadNotifications(update: (n: number) => number): void {
  counts = { ...counts, notifications: Math.max(0, update(counts.notifications)) };
  listeners.forEach((l) => l());
}

const onVisible = () => {
  if (document.visibilityState === "visible") void refreshUnread();
};

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!timer) {
    void refreshUnread();
    timer = setInterval(() => {
      if (document.visibilityState === "visible") void refreshUnread();
    }, EVERY_MS);
    document.addEventListener("visibilitychange", onVisible);
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = null;
      document.removeEventListener("visibilitychange", onVisible);
    }
  };
}

export function useUnreadCounts(): UnreadCounts {
  return useSyncExternalStore(subscribe, () => counts, () => ZERO);
}
