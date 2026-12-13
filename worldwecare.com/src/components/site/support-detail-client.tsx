"use client";

/**
 * /support/[id]: one request as a conversation with the team. Where
 * every SUPPORT_UPDATE notification lands.
 *
 * The member can reply (which reopens a resolved request) and can
 * close it when it's sorted. A closed request takes no more replies:
 * the server says so with `canReply`, and the page offers a new one.
 * Every action answers with the whole request, so the page replaces
 * what it has with what came back.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { serverText } from "@/lib/i18n-core";
import { timeAgo } from "@/lib/time-ago";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "./confirm-dialog";
import { useToast } from "./confession-parts";
import { useT } from "./locale-context";
import {
  RefChip,
  SUPPORT_CARD,
  SUPPORT_LIMITS,
  SupportKindChip,
  SupportStatusPill,
  appealTargetLabel,
  categoryLabel,
  type SupportMessage,
  type SupportTicketResponse,
} from "./support-parts";

export function SupportDetailClient({ initial }: { initial: SupportTicketResponse }) {
  const t = useT();
  const [toast, notify] = useToast();
  const [data, setData] = useState<SupportTicketResponse>(initial);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState<"reply" | "close" | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const { ticket, messages, canReply } = data;
  const base = `/api/user/support/tickets/${ticket.id}`;

  const reload = useCallback(async () => {
    const res = await fetch(base, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const d = (await res.json().catch(() => null)) as SupportTicketResponse | null;
    if (d?.ticket) setData(d);
  }, [base]);

  // A reply that arrives while the page is in the background shows up on return.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [reload]);

  const act = async (key: "reply" | "close", url: string, body?: unknown): Promise<boolean> => {
    if (busy) return false;
    setBusy(key);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: body === undefined ? undefined : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const d = (await res.json().catch(() => ({}))) as Partial<SupportTicketResponse> & { error?: string };
      if (!res.ok || !d.ticket) {
        notify(serverText(t, d?.error) || t("support.detail.failed", "That didn't work. Try again."));
        return false;
      }
      setData(d as SupportTicketResponse);
      return true;
    } catch {
      notify(t("support.detail.network", "Network error. Try again."));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const send = async () => {
    const wasResolved = ticket.status === "RESOLVED";
    const ok = await act("reply", `${base}/messages`, { body: reply.trim() });
    if (ok) {
      setReply("");
      notify(
        wasResolved
          ? t("support.detail.reopened", "Sent. Your request is open again.")
          : t("support.detail.sent", "Sent. We'll let you know when the team replies."),
      );
      requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }));
    }
  };

  const close = async () => {
    const ok = await act("close", `${base}/close`);
    setConfirmClose(false);
    if (ok) notify(t("support.detail.closedToast", "Closed. Glad it's sorted."));
  };

  const about =
    ticket.kind === "APPEAL" && ticket.targetType
      ? appealTargetLabel(t, ticket.targetType)
      : ticket.targetType === "DONATION"
        ? appealTargetLabel(t, "DONATION")
        : ticket.category
          ? categoryLabel(t, ticket.category)
          : null;

  return (
    <>
      <nav className="mb-3 text-[13px]">
        <Link href="/support" className="text-[color:var(--color-brand)] hover:underline">
          {t("support.new.back", "← My requests")}
        </Link>
      </nav>

      <article className={`${SUPPORT_CARD} p-5`}>
        <div className="flex flex-wrap items-center gap-1.5">
          <SupportKindChip kind={ticket.kind} />
          <SupportStatusPill status={ticket.status} />
          <RefChip value={ticket.ref} />
        </div>
        <h1 className="mt-2.5 break-words text-[21px] font-semibold leading-snug tracking-[-0.02em]">{ticket.subject}</h1>
        <p className="mt-1 text-[12.5px] text-[color:var(--color-text-subtle)]">
          {about && (
            <>
              {about}
              {" · "}
            </>
          )}
          {t("support.detail.opened", "Opened {when}", { when: timeAgo(t, ticket.createdAt) })}
        </p>

        <StatusNote status={ticket.status} />
      </article>

      {/* The conversation */}
      <section className={`${SUPPORT_CARD} mt-4 p-4 sm:p-5`} aria-label={t("support.detail.conversation", "Conversation")}>
        <ol className="space-y-3">
          {messages.map((m) => (
            <MessageRow key={m.id} m={m} />
          ))}
        </ol>
        <div ref={endRef} />

        {canReply ? (
          <div className="mt-4 border-t border-[color:var(--color-border-soft)] pt-4">
            {ticket.status === "RESOLVED" && (
              <p className="mb-2 text-[12.5px] text-[color:var(--color-text-muted)]">
                {t("support.detail.reopenHint", "Reopen by replying: the team will see it again.")}
              </p>
            )}
            <Textarea
              rows={3}
              value={reply}
              maxLength={SUPPORT_LIMITS.bodyMax}
              onChange={(e) => setReply(e.target.value)}
              aria-label={t("support.detail.replyLabel", "Your reply")}
              placeholder={t("support.detail.replyPlaceholder", "Write to the team…")}
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setConfirmClose(true)}
                disabled={!!busy}
                className="inline-flex h-9 items-center rounded-full border border-[color:var(--color-border)] px-3.5 text-[13px] font-medium text-[color:var(--color-text)] transition-colors hover:border-[color:var(--color-success)] hover:text-[color:var(--color-success-ink)] disabled:opacity-50"
              >
                {t("support.detail.sorted", "This is sorted")}
              </button>
              <div className="flex items-center gap-3">
                <span className="text-[11.5px] tabular-nums text-[color:var(--color-text-subtle)]">
                  {reply.length}/{SUPPORT_LIMITS.bodyMax}
                </span>
                <Button size="sm" loading={busy === "reply"} disabled={!reply.trim() || !!busy} onClick={() => void send()}>
                  {ticket.status === "RESOLVED" ? t("support.detail.sendReopen", "Send and reopen") : t("support.detail.send", "Send")}
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--color-border-soft)] pt-4">
            <p className="text-[13px] text-[color:var(--color-text-muted)]">
              {t("support.detail.closedNote", "This request is closed. Open a new one if you still need help.")}
            </p>
            <Link
              href="/support/new"
              className="inline-flex h-9 items-center rounded-full bg-[color:var(--color-brand)] px-4 text-[13px] font-semibold text-[color:var(--color-on-brand)] transition-colors hover:bg-[color:var(--color-brand-hover)]"
            >
              {t("support.list.new", "New request")}
            </Link>
          </div>
        )}
      </section>

      {confirmClose && (
        <ConfirmDialog
          title={t("support.detail.closeTitle", "Close this request?")}
          message={t("support.detail.closeBody", "Glad it's sorted. If you need help again later, open a new request.")}
          confirmLabel={t("support.detail.closeConfirm", "Close it")}
          cancelLabel={t("support.detail.cancel", "Cancel")}
          danger={false}
          loading={busy === "close"}
          onConfirm={() => void close()}
          onCancel={() => setConfirmClose(false)}
        />
      )}

      {toast}
    </>
  );
}

function StatusNote({ status }: { status: SupportTicketResponse["ticket"]["status"] }) {
  const t = useT();
  const [tone, text] =
    status === "WAITING_MEMBER"
      ? [
          "bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)]",
          t("support.detail.noteWaiting", "The team replied. Answer below, or tell us it's sorted."),
        ]
      : status === "RESOLVED"
        ? [
            "bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)]",
            t("support.detail.noteResolved", "The team marked this resolved. Still not right? Reopen it by replying."),
          ]
        : status === "CLOSED"
          ? [
              "bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-muted)]",
              t("support.detail.noteClosed", "Closed. Nobody will reply here any more."),
            ]
          : [
              "bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]",
              t("support.detail.noteOpen", "With the team. You'll get a notification when they reply."),
            ];
  return <p className={`mt-3 rounded-[12px] px-3.5 py-2.5 text-[13px] ${tone}`}>{text}</p>;
}

function MessageRow({ m }: { m: SupportMessage }) {
  const t = useT();
  if (m.authorType === "SYSTEM") {
    return (
      <li className="text-center text-[12px] text-[color:var(--color-text-subtle)]">
        {m.body} · {timeAgo(t, m.createdAt)}
      </li>
    );
  }
  const mine = m.authorType === "MEMBER";
  return (
    <li className={"flex " + (mine ? "justify-end" : "justify-start")}>
      <div className={"max-w-[88%] sm:max-w-[78%] " + (mine ? "text-right" : "")}>
        <p className="mb-1 flex flex-wrap items-center gap-x-1.5 text-[12px] text-[color:var(--color-text-subtle)] justify-start">
          {!mine && (
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[color:var(--color-brand)] text-[10px] font-bold text-[color:var(--color-on-brand)]">
              W
            </span>
          )}
          <span className={"font-semibold " + (mine ? "ml-auto text-[color:var(--color-text-muted)]" : "text-[color:var(--color-text)]")}>
            {mine ? t("support.detail.you", "You") : m.authorName}
          </span>
          <span>{timeAgo(t, m.createdAt)}</span>
        </p>
        <div
          className={
            "whitespace-pre-wrap break-words rounded-[16px] px-3.5 py-2.5 text-left text-[14px] leading-relaxed " +
            (mine
              ? "rounded-tr-[6px] bg-[color:var(--color-brand-tint)] text-[color:var(--color-text)]"
              : "rounded-tl-[6px] border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface-muted)]")
          }
        >
          {m.body}
        </div>
      </div>
    </li>
  );
}
