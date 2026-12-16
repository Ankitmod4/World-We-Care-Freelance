"use client";

/** The appeal page: why the account is banned or suspended, the appeal form, and the team's replies. */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "./locale-context";

interface State {
  status: "BANNED" | "SUSPENDED" | "ACTIVE";
  reason: string | null;
  until: string | null;
  appeal: { ref: string; status: string; createdAt: string; replies: Array<{ from: "MEMBER" | "TEAM"; body: string; at: string }> } | null;
}

export function AppealClient({ token }: { token: string }) {
  const t = useT();
  const [state, setState] = useState<State | null>(null);
  const [expired, setExpired] = useState(!token);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    const res = await fetch(`/api/user/auth/appeal?token=${encodeURIComponent(token)}`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) {
      setExpired(true);
      return;
    }
    setState((await res.json()) as State);
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const send = async () => {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/user/auth/appeal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, message }),
    }).catch(() => null);
    const d = (await res?.json().catch(() => ({}))) as { ref?: string; error?: string } | undefined;
    setBusy(false);
    if (!res?.ok) {
      if (res?.status === 401) setExpired(true);
      else setError(d?.error ?? t("appeal.failed", "Couldn't send it. Try again."));
      return;
    }
    setSent(d?.ref ?? "");
    setMessage("");
    await load();
  };

  if (expired) {
    return (
      <p>
        {t("appeal.expired", "This page has expired. Sign in again with your email and password to see your appeal or send one.")}{" "}
        <Link href="/login" className="font-medium text-[color:var(--color-brand)] hover:underline">
          {t("appeal.signIn", "Sign in")}
        </Link>
      </p>
    );
  }
  if (!state) return <p>{t("common.loading", "Loading…")}</p>;
  if (state.status === "ACTIVE") {
    return (
      <p>
        {t("appeal.active", "Your account is active again.")}{" "}
        <Link href="/login" className="font-medium text-[color:var(--color-brand)] hover:underline">
          {t("appeal.signIn", "Sign in")}
        </Link>
      </p>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div className="rounded-2xl border border-[color:var(--color-warning-soft)] bg-[color:var(--color-warning-soft)] p-4 text-[14.5px] text-[color:var(--color-warning-ink)]">
        <p className="font-semibold">
          {state.status === "BANNED"
            ? t("appeal.banned", "Your account is banned.")
            : t("appeal.suspended", "Your account is suspended until {date}.", { date: new Date(state.until!).toLocaleString() })}
        </p>
        {state.reason && <p className="mt-1">{t("appeal.reason", "Reason: {reason}", { reason: state.reason })}</p>}
      </div>

      {state.appeal && (
        <div className="space-y-3">
          <p className="text-[14px] font-semibold text-[color:var(--color-text)]">
            {t("appeal.yours", "Your appeal {ref}", { ref: state.appeal.ref })}
          </p>
          {state.appeal.replies.map((r, i) => (
            <div
              key={i}
              className={`rounded-xl p-3 text-[14px] ${r.from === "TEAM" ? "bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]" : "bg-[color:var(--color-surface-muted)]"}`}
            >
              <p className="text-[12px] font-semibold">
                {r.from === "TEAM" ? t("appeal.fromTeam", "The team") : t("appeal.fromYou", "You")} · {new Date(r.at).toLocaleString()}
              </p>
              <p className="mt-1 whitespace-pre-wrap">{r.body}</p>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-2">
        <p className="text-[14px] font-semibold text-[color:var(--color-text)]">
          {state.appeal ? t("appeal.addMore", "Add to your appeal") : t("appeal.why", "Why should we change this decision?")}
        </p>
        <Textarea value={message} rows={6} maxLength={5000} onChange={(e) => setMessage(e.target.value)} />
        {error && <p className="text-[13px] text-[color:var(--color-danger)]">{error}</p>}
        {sent !== null && (
          <p className="text-[13px] text-[color:var(--color-success-ink)]">
            {t("appeal.sent", "Sent. The team will review it; sign in again later to see their reply here.")}
          </p>
        )}
        <Button loading={busy} disabled={message.trim().length < 20} onClick={() => void send()}>
          {t("appeal.send", "Send appeal")}
        </Button>
      </div>
    </div>
  );
}
