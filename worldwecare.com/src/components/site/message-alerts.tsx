"use client";

/**
 * New-message pop-ups while the website is open.
 *
 * Until now the site only moved the Messages badge. This polls
 * GET /api/user/messages/alerts (there is no per-member live stream to
 * listen to — the only SSE streams are per conversation and per room)
 * and, for each new message:
 *
 *   • shows a small in-site toast with the sender and a snippet, unless
 *     it is from the conversation open on screen;
 *   • and, if the member switched it on in Settings → Notifications and
 *     the browser allowed it, a browser notification while the tab is
 *     in the background.
 *
 * Muted conversations, declined requests and blocked people never come
 * back from the server, so they never pop up.
 *
 * The cursor lives in the module, not the component: every page renders
 * its own SiteShell, and a component-held cursor would restart (and miss
 * or repeat messages) on every navigation.
 */

import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Img } from "@/components/ui/img";
import { useT } from "./locale-context";
import { refreshUnread } from "./unread-counts";

interface DmAlert {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string | null;
  snippet: string;
  hasImage: boolean;
  isRequest: boolean;
  createdAt: string;
}

const VISIBLE_MS = 15_000;
const HIDDEN_MS = 45_000;
const TOAST_MS = 7000;
const MAX_TOASTS = 3;
const PREF_KEY = "wwc:dm-browser-alerts";

/* ── browser-notification preference (per browser, like the permission itself) ── */

export function browserAlertsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export function getBrowserAlertsPref(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Turn browser notifications for new messages on or off. Turning them
 * on asks the browser for permission first; resolves to what is now in
 * effect ("on", "off", or "denied" when the browser said no).
 */
export async function setBrowserAlertsPref(on: boolean): Promise<"on" | "off" | "denied"> {
  if (!on) {
    try {
      localStorage.setItem(PREF_KEY, "0");
    } catch {
      /* private mode */
    }
    return "off";
  }
  if (!browserAlertsSupported()) return "denied";
  let perm = Notification.permission;
  if (perm === "default") perm = await Notification.requestPermission();
  if (perm !== "granted") return "denied";
  try {
    localStorage.setItem(PREF_KEY, "1");
  } catch {
    /* private mode: works for this page view */
  }
  return "on";
}

/* ── the poller (one per page, shared across SiteShell remounts) ── */

let cursor: string | null = null;
let toasts: DmAlert[] = [];
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let running = false;
let label = { photo: "Sent a photo", request: "Message request from {name}" };

function emit() {
  listeners.forEach((l) => l());
}

function dismiss(id: string) {
  toasts = toasts.filter((x) => x.id !== id);
  emit();
}

/** The conversation open and in view right now, by the other person's id. */
function openConversationWith(): string | null {
  if (document.visibilityState !== "visible") return null;
  const m = /^\/messages\/([^/?#]+)/.exec(window.location.pathname);
  return m ? decodeURIComponent(m[1]!) : null;
}

function notifyBrowser(a: DmAlert) {
  if (!getBrowserAlertsPref() || !browserAlertsSupported() || Notification.permission !== "granted") return;
  // In view, the toast is enough; a second alert for the same thing is noise.
  if (document.visibilityState === "visible" && document.hasFocus()) return;
  try {
    const n = new Notification(a.isRequest ? label.request.replace("{name}", a.senderName) : a.senderName, {
      body: a.snippet || (a.hasImage ? label.photo : ""),
      // Same message in two tabs: the browser shows it once.
      tag: `dm-${a.id}`,
      icon: a.senderAvatar ?? undefined,
    });
    n.onclick = () => {
      window.focus();
      window.location.href = `/messages/${encodeURIComponent(a.senderId)}`;
      n.close();
    };
  } catch {
    /* some mobile browsers only allow notifications from a service worker */
  }
}

async function poll() {
  try {
    const qs = cursor ? `?after=${encodeURIComponent(cursor)}` : "";
    const res = await fetch(`/api/user/messages/alerts${qs}`, { cache: "no-store" });
    if (res.ok) {
      const d = (await res.json()) as { messages: DmAlert[]; cursor: string };
      const first = cursor === null;
      cursor = d.cursor;
      if (!first && d.messages.length) {
        void refreshUnread();
        const open = openConversationWith();
        const fresh = d.messages.filter((m) => m.senderId !== open);
        for (const m of fresh) notifyBrowser(m);
        if (fresh.length) {
          toasts = [...toasts.filter((x) => !fresh.some((f) => f.id === x.id)), ...fresh].slice(-MAX_TOASTS);
          emit();
          for (const m of fresh) setTimeout(() => dismiss(m.id), TOAST_MS);
        }
      }
    }
  } catch {
    /* offline: try again next round */
  }
  schedule();
}

function schedule() {
  if (!running) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void poll(), document.visibilityState === "visible" ? VISIBLE_MS : HIDDEN_MS);
}

const onVisible = () => {
  if (running && document.visibilityState === "visible") {
    if (timer) clearTimeout(timer);
    void poll();
  }
};

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!running) {
    running = true;
    void poll();
    document.addEventListener("visibilitychange", onVisible);
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      running = false;
      if (timer) clearTimeout(timer);
      timer = null;
      document.removeEventListener("visibilitychange", onVisible);
    }
  };
}

const EMPTY: DmAlert[] = [];

export function MessageAlerts() {
  const t = useT();
  const router = useRouter();
  const items = useSyncExternalStore(subscribe, () => toasts, () => EMPTY);

  // Strings the poller uses outside React, in the reader's language.
  useEffect(() => {
    label = {
      photo: t("messages.alertPhoto", "Sent a photo"),
      request: t("messages.alertRequest", "Message request from {name}"),
    };
  }, [t]);

  if (!items.length) return null;
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[4.5rem] z-[65] flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-4 sm:items-end"
    >
      {items.map((a) => (
        <div
          key={a.id}
          className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-3 shadow-[var(--shadow-elevated)]"
        >
          <button
            type="button"
            onClick={() => {
              dismiss(a.id);
              router.push(`/messages/${encodeURIComponent(a.senderId)}`);
            }}
            className="flex min-w-0 flex-1 items-start gap-3 text-left"
          >
            {a.senderAvatar ? (
              <Img src={a.senderAvatar} alt="" variant="thumb" className="h-9 w-9 shrink-0 rounded-full object-cover" />
            ) : (
              <span
                aria-hidden
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--color-brand-soft)] text-[13px] font-semibold text-[color:var(--color-brand-ink)]"
              >
                {a.senderName.charAt(0).toUpperCase() || "?"}
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-semibold">
                {a.isRequest ? t("messages.alertRequest", "Message request from {name}", { name: a.senderName }) : a.senderName}
              </span>
              <span className="mt-0.5 line-clamp-2 break-words text-[12.5px] text-[color:var(--color-text-muted)]">
                {a.snippet || (a.hasImage ? t("messages.alertPhoto", "Sent a photo") : "")}
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => dismiss(a.id)}
            aria-label={t("common.dismiss", "Dismiss")}
            className="-mr-1 -mt-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[color:var(--color-text-subtle)] hover:bg-[color:var(--color-surface-muted)]"
          >
            <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden>
              <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      ))}
    </div>
  );
}
