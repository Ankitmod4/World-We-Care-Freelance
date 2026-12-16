"use client";

/**
 * The pieces the member's support pages share: the words for kinds,
 * topics, statuses and appeal targets, the pills, and the limits the
 * server enforces (src/lib/support.ts, which can't be imported here:
 * it pulls in Prisma).
 *
 * LITERAL t() calls throughout, so the string extractor can see every
 * key.
 */

import type { TFunction } from "@/lib/i18n-core";
import { useT } from "./locale-context";

export type SupportKind = "SUPPORT" | "COMPLAINT" | "DISPUTE" | "APPEAL";
export type SupportStatus = "OPEN" | "WAITING_MEMBER" | "RESOLVED" | "CLOSED";
export type SupportCategory = "ACCOUNT" | "PAYMENT" | "REFUND" | "PAYOUT" | "COURSE" | "SAFETY" | "CONTENT" | "TECHNICAL" | "OTHER" | "TEACHER";
export type AppealTarget = "POST" | "CONFESSION" | "CONFESSION_BLOCK" | "AID_REQUEST" | "COURSE" | "VERIFICATION" | "STREAMING";

export interface SupportTicketSummary {
  id: string;
  ref: string;
  kind: SupportKind;
  category: SupportCategory | null;
  subject: string;
  status: SupportStatus;
  targetType: AppealTarget | "DONATION" | "TEACHER" | null;
  targetId: string | null;
  lastMessageAt: string;
  createdAt: string;
  unread: boolean;
}

export interface SupportMessage {
  id: string;
  authorType: "MEMBER" | "ADMIN" | "SYSTEM";
  authorName: string;
  body: string;
  internal: boolean;
  createdAt: string;
}

export interface SupportTicketResponse {
  ticket: SupportTicketSummary;
  messages: SupportMessage[];
  canReply: boolean;
}

export interface AppealableDecision {
  targetType: AppealTarget;
  targetId: string;
  label: string;
  reason: string | null;
  decidedAt: string | null;
  appealOpen: boolean;
}

/** The same limits as SUPPORT_LIMITS in src/lib/support.ts. */
export const SUPPORT_LIMITS = {
  subjectMin: 5,
  subjectMax: 160,
  bodyMin: 10,
  bodyMax: 5000,
  openTicketsMax: 10,
} as const;

export const SUPPORT_KINDS: SupportKind[] = ["SUPPORT", "COMPLAINT", "DISPUTE", "APPEAL"];
export const SUPPORT_CATEGORIES: SupportCategory[] = [
  "ACCOUNT",
  "PAYMENT",
  "REFUND",
  "PAYOUT",
  "COURSE",
  "SAFETY",
  "CONTENT",
  "TECHNICAL",
  "OTHER",
];
export const APPEAL_TARGETS: AppealTarget[] = ["POST", "CONFESSION", "CONFESSION_BLOCK", "AID_REQUEST", "COURSE", "VERIFICATION", "STREAMING"];

export const SUPPORT_CARD =
  "rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] shadow-card";
export const SUPPORT_LABEL =
  "text-[12px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-subtle)]";

/** Still with the team or with the member: neither resolved nor closed. */
export function isActive(status: SupportStatus): boolean {
  return status === "OPEN" || status === "WAITING_MEMBER";
}

/* ── words ──────────────────────────────────────────────────── */

export function kindLabel(t: TFunction, kind: SupportKind): { label: string; emoji: string } {
  switch (kind) {
    case "COMPLAINT":
      return { label: t("support.kind.complaint", "Complaint"), emoji: "📣" };
    case "DISPUTE":
      return { label: t("support.kind.dispute", "Payment problem"), emoji: "💳" };
    case "APPEAL":
      return { label: t("support.kind.appeal", "Appeal"), emoji: "⚖️" };
    default:
      return { label: t("support.kind.support", "Help"), emoji: "💬" };
  }
}

export function categoryLabel(t: TFunction, c: string): string {
  switch (c) {
    case "ACCOUNT":
      return t("support.cat.account", "My account");
    case "PAYMENT":
      return t("support.cat.payment", "A payment");
    case "REFUND":
      return t("support.cat.refund", "A refund");
    case "PAYOUT":
      return t("support.cat.payout", "Getting paid");
    case "COURSE":
      return t("support.cat.course", "A course or class");
    case "SAFETY":
      return t("support.cat.safety", "Safety");
    case "CONTENT":
      return t("support.cat.content", "Something posted");
    case "TECHNICAL":
      return t("support.cat.technical", "Something isn't working");
    case "TEACHER":
      return t("support.cat.teacher", "A teacher");
    default:
      return t("support.cat.other", "Something else");
  }
}

export function statusLabel(t: TFunction, s: SupportStatus): string {
  switch (s) {
    case "OPEN":
      return t("support.status.open", "With the team");
    case "WAITING_MEMBER":
      return t("support.status.waiting", "Waiting for you");
    case "RESOLVED":
      return t("support.status.resolved", "Resolved");
    default:
      return t("support.status.closed", "Closed");
  }
}

export function appealTargetLabel(t: TFunction, target: string): string {
  switch (target) {
    case "POST":
      return t("support.target.post", "A removed post");
    case "CONFESSION":
      return t("support.target.confession", "A confession");
    case "CONFESSION_BLOCK":
      return t("support.target.confessionBlock", "Confession Wall block");
    case "AID_REQUEST":
      return t("support.target.aidRequest", "A help request");
    case "COURSE":
      return t("support.target.course", "A course");
    case "VERIFICATION":
      return t("support.target.verification", "A verification");
    case "STREAMING":
      return t("support.target.streaming", "Going live");
    case "DONATION":
      return t("support.target.donation", "One payment");
    case "TEACHER":
      return t("support.target.teacher", "A teacher");
    default:
      return target;
  }
}

/* ── pills ──────────────────────────────────────────────────── */

const PILL = "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold";

export function SupportStatusPill({ status }: { status: SupportStatus }) {
  const t = useT();
  const tone =
    status === "OPEN"
      ? "bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]"
      : status === "WAITING_MEMBER"
        ? "bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)]"
        : status === "RESOLVED"
          ? "bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)]"
          : "bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-muted)]";
  return <span className={`${PILL} ${tone}`}>{statusLabel(t, status)}</span>;
}

export function SupportKindChip({ kind }: { kind: SupportKind }) {
  const t = useT();
  const k = kindLabel(t, kind);
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[color:var(--color-surface-muted)] px-2 py-0.5 text-[11.5px] font-medium text-[color:var(--color-text-muted)]">
      <span aria-hidden>{k.emoji}</span>
      {k.label}
    </span>
  );
}

/** The ref in a monospace chip: "T-7K2M9Q". It's what the member quotes to the team. */
export function RefChip({ value }: { value: string }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-[6px] border border-[color:var(--color-border-soft)] px-1.5 py-0.5 font-mono text-[11px] tracking-[0.04em] text-[color:var(--color-text-muted)]">
      {value}
    </span>
  );
}
