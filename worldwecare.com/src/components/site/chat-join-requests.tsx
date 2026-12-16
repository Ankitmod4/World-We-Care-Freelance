"use client";

/**
 * Join requests, for a room's moderators. Rooms that ask people to wait
 * (crisis and Cavalry rooms) put joiners in PENDING; the app let
 * moderators answer them, the website had no screen for it. A bar under
 * the room's header says how many are waiting and opens the list.
 */

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Avatar } from "./chat-message";
import { useT } from "./locale-context";

interface JoinRequest { userId: string; userName: string; userAvatar: string | null; requestedAt: string }

const REFRESH_MS = 60_000;

export function JoinRequestsBar({ slug, onDecided }: { slug: string; onDecided: () => void }) {
  const t = useT();
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/user/chatrooms/${encodeURIComponent(slug)}/requests`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const d = (await res.json().catch(() => ({}))) as { requests?: JoinRequest[] };
    setRequests(d.requests ?? []);
  }, [slug]);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), REFRESH_MS);
    return () => clearInterval(id);
  }, [load]);

  async function decide(r: JoinRequest, approve: boolean) {
    setBusy(r.userId);
    setError(null);
    const res = await fetch(`/api/user/chatrooms/${encodeURIComponent(slug)}/requests/${encodeURIComponent(r.userId)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: approve ? "approve" : "decline" }),
    }).catch(() => null);
    setBusy(null);
    if (!res?.ok) {
      const d = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
      setError(d?.error ?? t("chat.requests.failed", "That didn't work. Try again."));
      return;
    }
    setRequests((list) => list.filter((x) => x.userId !== r.userId));
    if (approve) onDecided();
  }

  if (requests.length === 0) return null;
  return (
    <div className="shrink-0 border-b border-[color:var(--color-border-soft)] bg-[color:var(--color-brand-soft)]/60 px-3 py-2 sm:px-4">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 text-left text-[12.5px] font-medium text-[color:var(--color-brand-ink)]"
      >
        <span>
          {requests.length === 1
            ? t("chat.requests.one", "1 person is asking to join")
            : t("chat.requests.many", "{count} people are asking to join", { count: requests.length })}
        </span>
        <span className="shrink-0 underline underline-offset-2">{open ? t("chat.requests.hide", "Hide") : t("chat.requests.review", "Review")}</span>
      </button>
      {open && (
        <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto">
          {requests.map((r) => (
            <li key={r.userId} className="flex items-center gap-2.5 rounded-[12px] bg-[color:var(--color-surface)] px-2.5 py-2">
              <Avatar name={r.userName} url={r.userAvatar} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] font-medium">{r.userName}</p>
                <p className="text-[11.5px] text-[color:var(--color-text-subtle)]">{new Date(r.requestedAt).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
              </div>
              <Button size="sm" onClick={() => void decide(r, true)} loading={busy === r.userId} disabled={!!busy}>
                {t("chat.requests.approve", "Let in")}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void decide(r, false)} disabled={!!busy}>
                {t("chat.requests.decline", "Decline")}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-1.5 text-[12px] text-[color:var(--color-danger-ink)]">{error}</p>}
    </div>
  );
}
