"use client";

/**
 * Small pieces the support admin pages share: the words, the pills,
 * the waiting time and a JSON helper. The pill, the date, the toast
 * and the section title are the Confession Wall's, so every queue in
 * the admin looks the same.
 *
 * LITERAL t() CALLS, so the string extractor can find them.
 */

import { cn } from "@/lib/utils";
import { useT } from "@/components/site/locale-context";
import type { getTicketAdmin, listTicketsAdmin } from "@/lib/support";
import { Pill } from "../confessions/shared";
import type { FilterTab } from "./constants";

export { Pill, SectionTitle, When, useToast } from "../confessions/shared";

export type TicketList = Awaited<ReturnType<typeof listTicketsAdmin>>;
export type TicketListItem = TicketList["items"][number];
export type TicketDetail = Awaited<ReturnType<typeof getTicketAdmin>>;
export type TicketMessage = TicketDetail["messages"][number];
export type TicketStatus = TicketDetail["ticket"]["status"];
export type TicketPriority = TicketDetail["ticket"]["priority"];
export type TicketKind = TicketDetail["ticket"]["kind"];
type T = ReturnType<typeof useT>;
type Tone = "neutral" | "warning" | "brand" | "success" | "danger";

/** Every word these pages show about tickets. */
export function supportAdminLabels(t: T) {
  const filters: Record<FilterTab, string> = {
    ACTIVE: t("admin.support.filterActive", "Needs work"),
    OPEN: t("admin.support.filterOpen", "Waiting for us"),
    WAITING_MEMBER: t("admin.support.filterWaitingMember", "Waiting for the member"),
    RESOLVED: t("admin.support.filterResolved", "Resolved"),
    CLOSED: t("admin.support.filterClosed", "Closed"),
    ALL: t("admin.support.filterAll", "All"),
  };
  const statuses: Record<TicketStatus, string> = {
    OPEN: t("admin.support.statusOpen", "Waiting for us"),
    WAITING_MEMBER: t("admin.support.statusWaitingMember", "Waiting for the member"),
    RESOLVED: t("admin.support.statusResolved", "Resolved"),
    CLOSED: t("admin.support.statusClosed", "Closed"),
  };
  const kinds: Record<TicketKind, string> = {
    SUPPORT: t("admin.support.kindSupport", "Help"),
    COMPLAINT: t("admin.support.kindComplaint", "Complaint"),
    DISPUTE: t("admin.support.kindDispute", "Payment dispute"),
    APPEAL: t("admin.support.kindAppeal", "Appeal"),
  };
  const kindsPlural: Record<TicketKind, string> = {
    SUPPORT: t("admin.support.kindsSupport", "Help"),
    COMPLAINT: t("admin.support.kindsComplaint", "Complaints"),
    DISPUTE: t("admin.support.kindsDispute", "Payment disputes"),
    APPEAL: t("admin.support.kindsAppeal", "Appeals"),
  };
  const priorities: Record<TicketPriority, string> = {
    LOW: t("admin.support.priorityLow", "Low"),
    NORMAL: t("admin.support.priorityNormal", "Normal"),
    HIGH: t("admin.support.priorityHigh", "High"),
    URGENT: t("admin.support.priorityUrgent", "Urgent"),
  };
  const categories: Record<string, string> = {
    ACCOUNT: t("admin.support.catAccount", "Account"),
    PAYMENT: t("admin.support.catPayment", "Payment"),
    REFUND: t("admin.support.catRefund", "Refund"),
    PAYOUT: t("admin.support.catPayout", "Payout"),
    COURSE: t("admin.support.catCourse", "Course"),
    SAFETY: t("admin.support.catSafety", "Safety"),
    CONTENT: t("admin.support.catContent", "Content"),
    TECHNICAL: t("admin.support.catTechnical", "Technical"),
    OTHER: t("admin.support.catOther", "Other"),
    TEACHER: t("admin.support.catTeacher", "Teacher"),
  };
  const targets: Record<string, string> = {
    POST: t("admin.support.targetPost", "Removed post"),
    CONFESSION: t("admin.support.targetConfession", "Confession"),
    CONFESSION_BLOCK: t("admin.support.targetConfessionBlock", "Confession Wall block"),
    AID_REQUEST: t("admin.support.targetAidRequest", "Help request taken down"),
    COURSE: t("admin.support.targetCourse", "Course decision"),
    VERIFICATION: t("admin.support.targetVerification", "Verification decision"),
    STREAMING: t("admin.support.targetStreaming", "Going live turned off"),
    DONATION: t("admin.support.targetDonation", "One payment"),
    TEACHER: t("admin.support.targetTeacher", "A teacher"),
  };
  const memberStatuses: Record<"ACTIVE" | "DEACTIVATED" | "BANNED", string> = {
    ACTIVE: t("admin.support.memberActive", "Active"),
    DEACTIVATED: t("admin.support.memberDeactivated", "Deactivated"),
    BANNED: t("admin.support.memberBanned", "Banned"),
  };
  return { filters, statuses, kinds, kindsPlural, priorities, categories, targets, memberStatuses };
}
export type SupportAdminLabels = ReturnType<typeof supportAdminLabels>;

/* ── pills ─────────────────────────────────────────────────────── */

const STATUS_TONE: Record<TicketStatus, Tone> = {
  OPEN: "warning",
  WAITING_MEMBER: "brand",
  RESOLVED: "success",
  CLOSED: "neutral",
};

const PRIORITY_TONE: Record<TicketPriority, Tone> = {
  LOW: "neutral",
  NORMAL: "neutral",
  HIGH: "warning",
  URGENT: "danger",
};

const KIND_TONE: Record<TicketKind, Tone> = {
  SUPPORT: "brand",
  COMPLAINT: "warning",
  DISPUTE: "danger",
  APPEAL: "neutral",
};

export function StatusPill({ status, L }: { status: TicketStatus; L: SupportAdminLabels }) {
  return (
    <Pill tone={STATUS_TONE[status]} dot>
      {L.statuses[status]}
    </Pill>
  );
}

export function PriorityPill({ priority, L }: { priority: TicketPriority; L: SupportAdminLabels }) {
  return <Pill tone={PRIORITY_TONE[priority]}>{L.priorities[priority]}</Pill>;
}

export function KindPill({ kind, L }: { kind: TicketKind; L: SupportAdminLabels }) {
  return <Pill tone={KIND_TONE[kind]}>{L.kinds[kind]}</Pill>;
}

/** The ticket's ref, monospaced: "T-7K2M9Q". */
export function Ref({ value, className }: { value: string; className?: string }) {
  return <span className={cn("font-mono text-[12px] tracking-[0.04em] text-[color:var(--color-text-muted)]", className)}>{value}</span>;
}

/**
 * How long since the last message, short ("3h", "2d"). Red past three
 * days and amber past one while it's waiting for the team: that is the
 * number the queue is about.
 */
export function Waiting({ iso, status }: { iso: string; status: TicketStatus }) {
  const t = useT();
  const hours = (Date.now() - new Date(iso).getTime()) / 3_600_000;
  const mins = Math.max(0, Math.floor(hours * 60));
  const text =
    mins < 60
      ? t("admin.support.ageM", "{n}m", { n: mins })
      : hours < 24
        ? t("admin.support.ageH", "{n}h", { n: Math.floor(hours) })
        : t("admin.support.ageD", "{n}d", { n: Math.floor(hours / 24) });
  const tone =
    status === "OPEN" && hours >= 72
      ? "text-[color:var(--color-danger)] font-semibold"
      : status === "OPEN" && hours >= 24
        ? "text-[color:var(--color-warning-ink)] font-semibold"
        : "text-[color:var(--color-text-muted)]";
  return (
    <span className={cn("tabular-nums", tone)} suppressHydrationWarning title={new Date(iso).toLocaleString()}>
      {text}
    </span>
  );
}

/* ── JSON helper ───────────────────────────────────────────────── */

export type SendResult<D> = { ok: true; data: D } | { ok: false; error: string; status: number };

/** POST or PATCH JSON; on failure the server's `{error}`, or `fallback`. */
export async function sendJson<D>(method: "POST" | "PATCH", url: string, body: unknown, fallback: string): Promise<SendResult<D>> {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  const d = (await res?.json().catch(() => null)) as (D & { error?: string }) | null | undefined;
  if (!res?.ok || !d) return { ok: false, error: d?.error ?? fallback, status: res?.status ?? 0 };
  return { ok: true, data: d };
}
