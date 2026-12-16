"use client";

/**
 * Small pieces the Confession Wall's admin pages share: the words,
 * the pills, the reason modal, one report card and the toast.
 *
 * LITERAL t() CALLS (see report-reasons.ts for why).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/components/site/locale-context";
import { useAdminAccess } from "@/components/admin/admin-access";
import { allows } from "@/lib/admin-permissions";
import { reportReasons } from "@/lib/report-reasons";
import { cn } from "@/lib/utils";
import type {
  ConfessionAdminDetail,
  ConfessionDecision,
  RevealedAuthor,
  listConfessionsAdmin,
} from "@/lib/confessions-admin";
import type { ConfessionReportRow, ReportTargetState, listConfessionReports } from "@/lib/confession-reports";

export type AdminList = Awaited<ReturnType<typeof listConfessionsAdmin>>;
export type AdminItem = AdminList["items"][number];
export type AdminDetail = ConfessionAdminDetail;
export type AdminComment = AdminDetail["comments"][number];
export type HistoryRow = AdminDetail["history"][number];
export type ReportList = Awaited<ReturnType<typeof listConfessionReports>>;
export type ReportRow = ConfessionReportRow;
export type CStatus = AdminItem["status"];
export type Decision = ConfessionDecision;
export type Revealed = RevealedAuthor;
type T = ReturnType<typeof useT>;

/** Every word these pages show about the wall's states. */
export function confessionAdminLabels(t: T) {
  const statuses: Record<CStatus | "REPORTED" | "ALL", string> = {
    PENDING: t("confess.admin.statusPending", "Waiting"),
    REPORTED: t("confess.admin.statusReported", "Reported"),
    APPROVED: t("confess.admin.statusApproved", "Live"),
    REJECTED: t("confess.admin.statusRejected", "Not published"),
    REMOVED: t("confess.admin.statusRemoved", "Taken down"),
    ALL: t("confess.admin.statusAll", "All"),
  };
  const held: Record<"WORDS" | "REVIEW", string> = {
    WORDS: t("confess.admin.heldWords", "Held: banned word"),
    REVIEW: t("confess.admin.heldReview", "Held: approval is on"),
  };
  const targetStates: Record<ReportTargetState, string> = {
    LIVE: t("confess.admin.targetLive", "Still up"),
    WAITING: t("confess.admin.targetWaiting", "Waiting for review"),
    TAKEN_DOWN: t("confess.admin.targetTakenDown", "Taken down"),
    DELETED: t("confess.admin.targetDeleted", "Deleted"),
  };
  const reportStatuses: Record<"OPEN" | "RESOLVED" | "DISMISSED", string> = {
    OPEN: t("confess.admin.reportOpen", "Open"),
    RESOLVED: t("confess.admin.reportResolved", "Resolved"),
    DISMISSED: t("confess.admin.reportDismissed", "Dismissed"),
  };
  const decisions: Record<Decision, { label: string; done: string }> = {
    approve: { label: t("confess.admin.approve", "Approve"), done: t("confess.admin.approved", "Approved. It's on the wall.") },
    reject: { label: t("confess.admin.reject", "Don't publish"), done: t("confess.admin.rejected", "Not published. The author has been told.") },
    remove: { label: t("confess.admin.remove", "Take down"), done: t("confess.admin.removed", "Taken down. The author has been told.") },
    restore: { label: t("confess.admin.restore", "Put it back"), done: t("confess.admin.restored", "Back on the wall.") },
  };
  const history: Record<string, string> = {
    CONTENT_APPROVED: t("confess.admin.hApproved", "Approved"),
    CONTENT_REJECTED: t("confess.admin.hRejected", "Not published"),
    CONFESSION_REMOVED: t("confess.admin.hRemoved", "Taken down"),
    CONFESSION_RESTORED: t("confess.admin.hRestored", "Put back"),
    CONFESSION_COMMENT_REMOVED: t("confess.admin.hCommentRemoved", "Comment removed"),
    CONFESSION_COMMENT_RESTORED: t("confess.admin.hCommentRestored", "Comment put back"),
    REPORT_RESOLVED: t("confess.admin.hReportResolved", "Report resolved"),
    REPORT_DISMISSED: t("confess.admin.hReportDismissed", "Report dismissed"),
    CONFESSION_AUTHOR_REVEALED: t("confess.admin.hRevealed", "Author looked up"),
    CONFESSION_POSTING_BLOCKED: t("confess.admin.hBlocked", "Author blocked from the wall"),
    CONFESSION_POSTING_UNBLOCKED: t("confess.admin.hUnblocked", "Author allowed back on the wall"),
  };
  return { statuses, held, targetStates, reportStatuses, decisions, history };
}
export type ConfessionAdminLabels = ReturnType<typeof confessionAdminLabels>;

/* ── pills ─────────────────────────────────────────────────────── */

type Tone = "neutral" | "warning" | "brand" | "success" | "danger";

const TONE: Record<Tone, { pill: string; dot: string }> = {
  neutral: {
    pill: "bg-[color:var(--color-surface-hover)] text-[color:var(--color-text-muted)] border-transparent",
    dot: "bg-[color:var(--color-text-subtle)]",
  },
  warning: {
    pill: "bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)] border-[color:var(--color-warning-soft)]",
    dot: "bg-[color:var(--color-warning)]",
  },
  brand: {
    pill: "bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand-ink)] border-[color:var(--color-brand-soft)]",
    dot: "bg-[color:var(--color-brand)]",
  },
  success: {
    pill: "bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)] border-[color:var(--color-success-soft)]",
    dot: "bg-[color:var(--color-success)]",
  },
  danger: {
    pill: "bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)] border-[color:var(--color-danger-soft)]",
    dot: "bg-[color:var(--color-danger)]",
  },
};

const STATUS_TONE: Record<CStatus, Tone> = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "danger",
  REMOVED: "neutral",
};

export function Pill({ tone = "neutral", dot = false, children }: { tone?: Tone; dot?: boolean; children: React.ReactNode }) {
  const s = TONE[tone];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10.5px] font-medium whitespace-nowrap",
        s.pill,
      )}
    >
      {dot && <span className={cn("h-1.5 w-1.5 rounded-full", s.dot)} />}
      {children}
    </span>
  );
}

export function StatusPill({ status, L }: { status: CStatus; L: ConfessionAdminLabels }) {
  return (
    <Pill tone={STATUS_TONE[status]} dot>
      {L.statuses[status]}
    </Pill>
  );
}

/** A date in the reader's own locale and time zone (rendered on the server first). */
export function When({ iso, withTime = false }: { iso: string | null; withTime?: boolean }) {
  if (!iso) return <>—</>;
  const d = new Date(iso);
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {withTime ? d.toLocaleString() : d.toLocaleDateString()}
    </time>
  );
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{children}</h2>;
}

/* ── toast ─────────────────────────────────────────────────────── */

export function useToast() {
  const [toast, setToast] = useState<{ ok: boolean; message: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const push = useCallback((ok: boolean, message: string) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ ok, message });
    timer.current = setTimeout(() => setToast(null), 3500);
  }, []);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const node = toast ? (
    <div className="fixed bottom-6 right-6 z-40 max-w-sm" role="status">
      <div
        className={cn(
          "rounded-[12px] px-4 py-3 shadow-[var(--shadow-elevated)] text-[13.5px]",
          toast.ok
            ? "bg-[color:var(--color-success)] text-[color:var(--color-on-success)]"
            : "bg-[color:var(--color-danger)] text-[color:var(--color-on-danger)]",
        )}
      >
        {toast.message}
      </div>
    </div>
  ) : null;
  return { push, node };
}

/* ── reason modal ──────────────────────────────────────────────── */

export interface ReasonRequest {
  title: string;
  /** Shown above the field, e.g. who reads the reason. */
  intro?: string;
  /** A boxed warning, e.g. "this is recorded in the audit log". */
  warning?: string;
  label: string;
  /** 0 = optional. */
  minLength: number;
  confirmLabel: string;
  danger?: boolean;
  /** Resolves to an error to show, or null when done. */
  submit: (reason: string) => Promise<string | null>;
}

/**
 * One modal for every "why?" on these pages: reject, take down,
 * remove a comment, block, reveal. Pass null to close it.
 */
export function ReasonModal({ request, onClose }: { request: ReasonRequest | null; onClose: () => void }) {
  const t = useT();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!request) return;
    setReason("");
    setError(null);
    setBusy(false);
    requestAnimationFrame(() => fieldRef.current?.focus());
  }, [request]);

  useEffect(() => {
    if (!request) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [request, busy, onClose]);

  if (!request) return null;
  const tooShort = request.minLength > 0 && reason.trim().length < request.minLength;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (tooShort) {
      setError(t("confess.admin.reasonTooShort", "Write at least {n} characters.", { n: request.minLength }));
      return;
    }
    setBusy(true);
    setError(null);
    const err = await request.submit(reason.trim());
    setBusy(false);
    if (err) setError(err);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={busy ? undefined : onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="reason-title"
        className="relative w-full sm:max-w-md bg-[color:var(--color-surface)] rounded-t-2xl sm:rounded-2xl border border-[color:var(--color-border)] shadow-[var(--shadow-elevated)] overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[color:var(--color-border-soft)] flex items-center justify-between gap-3">
          <h2 id="reason-title" className="text-[16px] font-semibold tracking-[-0.01em]">
            {request.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label={t("confess.admin.close", "Close")}
            className="min-h-11 min-w-11 flex items-center justify-center rounded-[10px] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)] hover:bg-[color:var(--color-surface-hover)] disabled:opacity-50"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="M4 4l8 8M12 4L4 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <form onSubmit={submit} className="p-5 space-y-4">
          {request.intro && <p className="text-[13px] text-[color:var(--color-text-muted)]">{request.intro}</p>}
          {request.warning && (
            <div className="rounded-[10px] bg-[color:var(--color-warning-soft)] border border-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)] text-[13px] px-3 py-2">
              {request.warning}
            </div>
          )}
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-[color:var(--color-text)]">
              {request.label}
              {request.minLength === 0 && (
                <span className="font-normal text-[color:var(--color-text-subtle)]"> {t("confess.admin.optional", "(optional)")}</span>
              )}
            </span>
            <Textarea
              ref={fieldRef}
              rows={4}
              maxLength={2000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              invalid={!!error && tooShort}
            />
          </label>
          {error && (
            <div className="rounded-[10px] bg-[color:var(--color-danger-soft)] border border-[color:var(--color-danger-soft)] text-[color:var(--color-danger)] text-[13px] px-3 py-2">
              {error}
            </div>
          )}
          <div className="flex gap-2 pt-1">
            <Button type="button" variant="secondary" className="flex-1" onClick={onClose} disabled={busy}>
              {t("confess.admin.cancel", "Cancel")}
            </Button>
            <Button
              type="submit"
              variant={request.danger ? "danger" : "primary"}
              className="flex-1"
              loading={busy}
              disabled={tooShort}
            >
              {request.confirmLabel}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ── one report ────────────────────────────────────────────────── */

/**
 * A report on a confession or one of its comments, with resolve,
 * dismiss and "resolve and take down" while it is open. Used on the
 * confession's page and in the wall's report queue.
 */
export function ReportCard({
  report: r,
  L,
  showConfessionLink = false,
  onDone,
}: {
  report: ReportRow;
  L: ConfessionAdminLabels;
  /** In the queue: link to the confession it is on. */
  showConfessionLink?: boolean;
  /** After an action; `error` is set when it failed. */
  onDone: (result: { ok: true; message: string } | { ok: false; error: string; stale: boolean }) => void | Promise<void>;
}) {
  const t = useT();
  const reasons = reportReasons(t);
  const [busy, setBusy] = useState<"resolve" | "dismiss" | "takeDown" | null>(null);
  const [note, setNote] = useState("");
  const [modal, setModal] = useState<ReasonRequest | null>(null);
  const access = useAdminAccess();
  const canSuspend = allows(access, ["members.suspend", "members.manage"]);
  const [suspending, setSuspending] = useState<{ days: number; reason: string; busy: boolean; error: string | null } | null>(null);
  const h = r.authorHistory;
  const strikes = h ? h.removedConfessions + h.removedComments + h.upheldReports : 0;

  const suspendAuthor = async () => {
    if (!suspending) return;
    setSuspending({ ...suspending, busy: true, error: null });
    const res = await fetch("/api/admin/confessions/suspend", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetType: r.targetType, targetId: r.targetId, days: suspending.days, reason: suspending.reason.trim() }),
    }).catch(() => null);
    const d = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
    if (!res?.ok) {
      setSuspending({ ...suspending, busy: false, error: d?.error ?? t("confess.admin.failed", "That didn't work. Try again.") });
      return;
    }
    setSuspending(null);
    await onDone({ ok: true, message: t("confess.admin.suspended", "The author is suspended for {days} days.", { days: suspending.days }) });
  };

  // Its author deleted it, so its page is gone: blocking happens here.
  // The server finds the author through the report.
  const blockAuthor = () =>
    setModal({
      title: t("confess.admin.blockTitle", "Block the author from the wall"),
      intro: t(
        "confess.admin.blockIntro",
        "They won't be able to post confessions or comment on the wall. You still won't see who they are. They are told, with your reason.",
      ),
      label: t("confess.admin.reason", "Reason"),
      minLength: 5,
      confirmLabel: t("confess.admin.block", "Block"),
      danger: true,
      submit: async (reason) => {
        const res = await fetch("/api/admin/confessions/block", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetType: r.targetType, targetId: r.targetId, blocked: true, reason }),
        }).catch(() => null);
        const d = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
        if (!res?.ok) return d?.error ?? t("confess.admin.failed", "That didn't work. Try again.");
        setModal(null);
        await onDone({ ok: true, message: t("confess.admin.blocked", "Blocked from the wall.") });
        return null;
      },
    });

  const act = async (action: "resolve" | "dismiss", takeDown = false) => {
    setBusy(takeDown ? "takeDown" : action);
    const res = await fetch(`/api/admin/confessions/reports/${r.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...(note.trim() && { resolution: note.trim() }), ...(takeDown && { takeDown: true }) }),
    }).catch(() => null);
    const d = (await res?.json().catch(() => ({}))) as { error?: string; takenDown?: boolean } | undefined;
    setBusy(null);
    if (!res?.ok) {
      await onDone({ ok: false, error: d?.error ?? t("confess.admin.failed", "That didn't work. Try again."), stale: res?.status === 409 });
      return;
    }
    setNote("");
    await onDone({
      ok: true,
      message: d?.takenDown
        ? t("confess.admin.reportTakenDown", "Resolved and taken down.")
        : action === "dismiss"
          ? t("confess.admin.reportDismissedToast", "Report dismissed.")
          : t("confess.admin.reportResolvedToast", "Report resolved."),
    });
  };

  const isComment = r.targetType === "COMMENT";
  const href = `/admin/confessions/${r.confessionId}${isComment ? `#comment-${r.targetId}` : ""}`;
  const reasonLabel = reasons.find((x) => x.value === r.reason)?.label ?? r.reason;
  const link = "text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline";

  return (
    <Card>
      <CardBody className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-[color:var(--color-text-subtle)]">
          <Pill tone={r.reason === "SELF_HARM" ? "danger" : "warning"}>{reasonLabel}</Pill>
          <span className="font-medium text-[color:var(--color-text-muted)]">
            {isComment ? t("confess.admin.onComment", "Comment") : t("confess.admin.onConfession", "Confession")}
          </span>
          {r.isAnonymous && <Pill>{t("confess.admin.anonymous", "Anonymous")}</Pill>}
          <Pill tone={r.targetState === "LIVE" ? "brand" : "neutral"}>{L.targetStates[r.targetState]}</Pill>
          <span>
            {t("confess.admin.reportedBy", "Reported by {name}", { name: r.reporterName ?? t("confess.admin.aMember", "a member") })}
            {" · "}
            <When iso={r.createdAt} withTime />
          </span>
        </div>

        <div className="max-h-60 overflow-y-auto whitespace-pre-wrap break-words text-[14px] leading-relaxed">{r.snapshot}</div>
        <p className="text-[11.5px] text-[color:var(--color-text-subtle)]">
          {t("confess.admin.snapshotHint", "The words when it was reported.")}
        </p>
        {r.notes && (
          <p className="border-l-2 border-[color:var(--color-border)] pl-3 text-[12.5px] italic text-[color:var(--color-text-muted)] whitespace-pre-wrap break-words">
            {t("confess.admin.reporterSaid", "Reporter:")} “{r.notes}”
          </p>
        )}

        {h && (
          <p className="text-[12px] text-[color:var(--color-text-muted)]">
            {strikes >= 3 && (
              <span className="mr-1.5 rounded-full bg-[color:var(--color-danger)]/12 px-2 py-0.5 text-[11px] font-semibold text-[color:var(--color-danger)]">
                {t("confess.admin.repeatOffender", "Repeat offender")}
              </span>
            )}
            {t("confess.admin.authorHistory", "This author before: {confessions} confessions and {comments} comments taken down, {reports} reports upheld.", {
              confessions: h.removedConfessions,
              comments: h.removedComments,
              reports: h.upheldReports,
            })}
            {h.blocked && ` ${t("confess.admin.authorBlocked", "Blocked from the wall.")}`}
            {h.suspended && ` ${t("confess.admin.authorSuspended", "Suspended now.")}`}
          </p>
        )}

        {suspending && (
          <div className="space-y-2 rounded-xl border border-[color:var(--color-border-soft)] p-3">
            <p className="text-[12.5px] text-[color:var(--color-text-muted)]">
              {t("confess.admin.suspendIntro", "Suspends their whole account: they can't sign in until it ends. You still won't see who they are. They are told, with your reason, and can appeal.")}
            </p>
            <div className="flex flex-wrap gap-2">
              {[7, 30, 90].map((n) => (
                <Button key={n} size="sm" variant={suspending.days === n ? "primary" : "secondary"} onClick={() => setSuspending({ ...suspending, days: n })}>
                  {t("confess.admin.days", "{count} days", { count: n })}
                </Button>
              ))}
            </div>
            <Input
              value={suspending.reason}
              onChange={(e) => setSuspending({ ...suspending, reason: e.target.value })}
              maxLength={2000}
              placeholder={t("confess.admin.reason", "Reason")}
              aria-label={t("confess.admin.reason", "Reason")}
            />
            {suspending.error && <p className="text-[12px] text-[color:var(--color-danger)]">{suspending.error}</p>}
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setSuspending(null)}>
                {t("common.cancel", "Cancel")}
              </Button>
              <Button size="sm" variant="danger" loading={suspending.busy} disabled={suspending.reason.trim().length < 5} onClick={() => void suspendAuthor()}>
                {t("confess.admin.suspendConfirm", "Suspend")}
              </Button>
            </div>
          </div>
        )}

        {r.status === "OPEN" ? (
          <>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={2000}
              aria-label={t("confess.admin.reportNote", "Note")}
              placeholder={
                r.targetState === "LIVE"
                  ? t("confess.admin.reportNoteTakeDown", "Note (optional). If you take it down, the author reads this as the reason.")
                  : t("confess.admin.reportNotePlaceholder", "Note for the team (optional)")
              }
            />
            <div className="flex flex-wrap items-center gap-2">
              {showConfessionLink && (
                <Link href={href} className={link}>
                  {t("confess.admin.openConfession", "Open the confession")}
                </Link>
              )}
              <span className="flex-1" />
              <Button size="sm" variant="ghost" loading={busy === "dismiss"} disabled={!!busy} onClick={() => void act("dismiss")}>
                {t("confess.admin.dismiss", "Dismiss")}
              </Button>
              <Button size="sm" variant="secondary" loading={busy === "resolve"} disabled={!!busy} onClick={() => void act("resolve")}>
                {t("confess.admin.resolve", "Resolve")}
              </Button>
              {r.targetState === "LIVE" && (
                <Button size="sm" variant="danger" loading={busy === "takeDown"} disabled={!!busy} onClick={() => void act("resolve", true)}>
                  {t("confess.admin.resolveTakeDown", "Resolve and take down")}
                </Button>
              )}
              {r.targetState === "DELETED" && (
                <Button size="sm" variant="danger" disabled={!!busy} onClick={blockAuthor}>
                  {t("confess.admin.blockAuthorShort", "Block the author")}
                </Button>
              )}
              {canSuspend && h && !h.suspended && !suspending && (
                <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => setSuspending({ days: 7, reason: "", busy: false, error: null })}>
                  {t("confess.admin.suspendAuthor", "Suspend the author")}
                </Button>
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[12px] text-[color:var(--color-text-subtle)] flex-1 min-w-0 break-words">
              {L.reportStatuses[r.status]}
              {r.resolvedByName && ` · ${r.resolvedByName}`}
              {r.resolvedAt && (
                <>
                  {" · "}
                  <When iso={r.resolvedAt} withTime />
                </>
              )}
              {r.resolution && ` · ${r.resolution}`}
            </p>
            {showConfessionLink && (
              <Link href={href} className={link}>
                {t("confess.admin.openConfession", "Open the confession")}
              </Link>
            )}
          </div>
        )}
      </CardBody>
      <ReasonModal request={modal} onClose={() => setModal(null)} />
    </Card>
  );
}
