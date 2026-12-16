"use client";

/**
 * Small pieces the Cavalry admin pages share: the words, the pills,
 * one report card and a JSON POST helper. The pill, the date, the
 * toast and the reason modal are the Confession Wall's, so every
 * moderation queue looks the same.
 *
 * LITERAL t() CALLS, so the string extractor can find them.
 */

import { useState } from "react";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "@/components/site/locale-context";
import type { getAidAdmin, listAidAdmin, listAidReports } from "@/lib/aid-admin";
import { Pill, When } from "../confessions/shared";

export { Pill, ReasonModal, SectionTitle, When, useToast, type ReasonRequest } from "../confessions/shared";

export type AidList = Awaited<ReturnType<typeof listAidAdmin>>;
export type AidListItem = AidList["items"][number];
export type AidDetail = Awaited<ReturnType<typeof getAidAdmin>>;
export type AidDetailUpdate = AidDetail["updates"][number];
export type AidReportList = Awaited<ReturnType<typeof listAidReports>>;
export type AidQueueReport = AidReportList["items"][number];
export type AidStatus = AidDetail["item"]["status"];
export type AidSection = AidDetail["item"]["section"];
export type AidDecision = AidDetail["actions"][number];
type T = ReturnType<typeof useT>;
type Tone = "neutral" | "warning" | "brand" | "success" | "danger";

/** A report as both the queue and the request page have it. */
export interface AidReportLike {
  id: string;
  reason: string;
  notes: string | null;
  status: "OPEN" | "RESOLVED" | "DISMISSED";
  reporterName: string;
  resolution: string | null;
  resolvedAt?: string | null;
  createdAt: string;
}

/** Every word these pages show about Cavalry requests. */
export function cavalryAdminLabels(t: T) {
  const sections: Record<AidSection, string> = {
    RESCUE: t("admin.cavalry.req.sectionRescue", "Rescue"),
    FIRST_RESPONDERS: t("admin.cavalry.req.sectionResponders", "First Responders"),
  };
  const filters: Record<"PENDING" | "REPORTED" | "ACTIVE" | "COMPLETED" | "DONE" | "REMOVED" | "ALL", string> = {
    PENDING: t("admin.cavalry.req.filterPending", "Waiting"),
    REPORTED: t("admin.cavalry.req.filterReported", "Reported"),
    ACTIVE: t("admin.cavalry.req.filterActive", "Active"),
    COMPLETED: t("admin.cavalry.req.filterCompleted", "Completed"),
    DONE: t("admin.cavalry.req.filterDone", "Resolved or closed"),
    REMOVED: t("admin.cavalry.req.filterRemoved", "Taken down"),
    ALL: t("admin.cavalry.req.filterAll", "All"),
  };
  const statuses: Record<AidStatus, string> = {
    PENDING: t("admin.cavalry.req.statusPending", "Waiting for review"),
    OPEN: t("admin.cavalry.req.statusOpen", "Open"),
    IN_PROGRESS: t("admin.cavalry.req.statusInProgress", "In progress"),
    RESOLVED: t("admin.cavalry.req.statusResolved", "Resolved"),
    CLOSED: t("admin.cavalry.req.statusClosed", "Closed"),
    REMOVED: t("admin.cavalry.req.statusRemoved", "Taken down"),
  };
  const kinds: Record<string, string> = {
    FOOD: t("admin.cavalry.req.kindFood", "Food"),
    SHELTER: t("admin.cavalry.req.kindShelter", "Shelter"),
    CLOTHING: t("admin.cavalry.req.kindClothing", "Clothing"),
    MEDICAL: t("admin.cavalry.req.kindMedical", "Medical"),
    ANIMAL: t("admin.cavalry.req.kindAnimal", "Animal"),
    TRANSPORT: t("admin.cavalry.req.kindTransport", "Transport"),
    SUPPLIES: t("admin.cavalry.req.kindSupplies", "Supplies"),
    COMMUNITY: t("admin.cavalry.req.kindCommunity", "Community"),
    ELDERLY: t("admin.cavalry.req.kindElderly", "Older person"),
    NATURAL_DISASTER: t("admin.cavalry.req.kindNaturalDisaster", "Natural disaster"),
    ACCIDENT: t("admin.cavalry.req.kindAccident", "Accident"),
    FIRE: t("admin.cavalry.req.kindFire", "Fire"),
    MEDICAL_EMERGENCY: t("admin.cavalry.req.kindMedicalEmergency", "Medical emergency"),
    ANIMAL_EMERGENCY: t("admin.cavalry.req.kindAnimalEmergency", "Animal emergency"),
    MISSING_PERSON: t("admin.cavalry.req.kindMissingPerson", "Missing person"),
    RESCUE_OPERATION: t("admin.cavalry.req.kindRescueOperation", "Emergency rescue operation"),
    COMMUNITY_SAFETY: t("admin.cavalry.req.kindCommunitySafety", "Community safety"),
    PUBLIC_UPDATE: t("admin.cavalry.req.kindPublicUpdate", "Public update"),
    CRIME: t("admin.cavalry.req.kindCrime", "Crime"),
    CORRUPTION: t("admin.cavalry.req.kindCorruption", "Corruption"),
    OTHER: t("admin.cavalry.req.kindOther", "Other"),
  };
  const urgencies: Record<string, string> = {
    LOW: t("admin.cavalry.req.urgencyLow", "Low"),
    MEDIUM: t("admin.cavalry.req.urgencyMedium", "Medium"),
    HIGH: t("admin.cavalry.req.urgencyHigh", "High"),
    CRITICAL: t("admin.cavalry.req.urgencyCritical", "Critical"),
  };
  const held: Record<string, string> = {
    WORDS: t("admin.cavalry.req.heldWords", "Held: banned word"),
  };
  const reportReasons: Record<string, string> = {
    MISLEADING: t("admin.cavalry.req.reasonMisleading", "Fake or misleading"),
    UNSAFE: t("admin.cavalry.req.reasonUnsafe", "Puts someone in danger"),
    PRIVACY: t("admin.cavalry.req.reasonPrivacy", "Shows someone without consent"),
    SPAM: t("admin.cavalry.req.reasonSpam", "Spam"),
    OTHER: t("admin.cavalry.req.reasonOther", "Other"),
  };
  const reportStatuses: Record<"OPEN" | "RESOLVED" | "DISMISSED" | "ALL", string> = {
    OPEN: t("admin.cavalry.req.reportOpen", "Open"),
    RESOLVED: t("admin.cavalry.req.reportResolved", "Resolved"),
    DISMISSED: t("admin.cavalry.req.reportDismissed", "Dismissed"),
    ALL: t("admin.cavalry.req.reportAll", "All"),
  };
  const roles: Record<string, string> = {
    AUTHOR: t("admin.cavalry.req.roleAuthor", "Author"),
    VOLUNTEER: t("admin.cavalry.req.roleVolunteer", "Volunteer"),
    RESPONDER: t("admin.cavalry.req.roleResponder", "Responder"),
    ORGANIZATION: t("admin.cavalry.req.roleOrganization", "Organisation"),
    ADMIN: t("admin.cavalry.req.roleAdmin", "World We Care team"),
  };
  const volunteerStatuses: Record<string, string> = {
    OFFERED: t("admin.cavalry.req.volOffered", "Offered"),
    ACCEPTED: t("admin.cavalry.req.volAccepted", "Accepted"),
    DECLINED: t("admin.cavalry.req.volDeclined", "Declined"),
    WITHDRAWN: t("admin.cavalry.req.volWithdrawn", "Withdrawn"),
  };
  const decisions: Record<AidDecision, { label: string; done: string }> = {
    approve: { label: t("admin.cavalry.req.approve", "Approve"), done: t("admin.cavalry.req.approved", "Approved. It's up, and the author has been told.") },
    remove: { label: t("admin.cavalry.req.remove", "Take down"), done: t("admin.cavalry.req.removed", "Taken down. The author has been told.") },
    restore: { label: t("admin.cavalry.req.restore", "Put it back"), done: t("admin.cavalry.req.restored", "Back up. The author has been told.") },
    resolve: { label: t("admin.cavalry.req.resolve", "Mark resolved"), done: t("admin.cavalry.req.resolved", "Marked resolved. The author has been told.") },
    close: { label: t("admin.cavalry.req.close", "Close"), done: t("admin.cavalry.req.closed", "Closed. The author has been told.") },
    reopen: { label: t("admin.cavalry.req.reopen", "Reopen"), done: t("admin.cavalry.req.reopened", "Reopened. The author has been told.") },
  };
  const history: Record<string, string> = {
    AID_REQUEST_APPROVED: t("admin.cavalry.req.hApproved", "Approved"),
    AID_REQUEST_REMOVED: t("admin.cavalry.req.hRemoved", "Taken down"),
    AID_REQUEST_RESTORED: t("admin.cavalry.req.hRestored", "Put back"),
    AID_REQUEST_STATUS_CHANGED: t("admin.cavalry.req.hStatusChanged", "Status changed"),
    AID_UPDATE_REMOVED: t("admin.cavalry.req.hUpdateRemoved", "Update removed"),
    AID_REPORT_CLOSED: t("admin.cavalry.req.hReportClosed", "Report closed"),
  };
  return {
    sections,
    filters,
    statuses,
    kinds,
    urgencies,
    held,
    reportReasons,
    reportStatuses,
    roles,
    volunteerStatuses,
    decisions,
    history,
  };
}
export type CavalryAdminLabels = ReturnType<typeof cavalryAdminLabels>;

/* ── pills ─────────────────────────────────────────────────────── */

const STATUS_TONE: Record<AidStatus, Tone> = {
  PENDING: "warning",
  OPEN: "success",
  IN_PROGRESS: "brand",
  RESOLVED: "neutral",
  CLOSED: "neutral",
  REMOVED: "danger",
};

const URGENCY_TONE: Record<string, Tone> = {
  LOW: "neutral",
  MEDIUM: "brand",
  HIGH: "warning",
  CRITICAL: "danger",
};

export function StatusPill({ status, L }: { status: AidStatus; L: CavalryAdminLabels }) {
  return (
    <Pill tone={STATUS_TONE[status]} dot>
      {L.statuses[status]}
    </Pill>
  );
}

export function SectionPill({ section, L }: { section: AidSection; L: CavalryAdminLabels }) {
  return <Pill tone={section === "RESCUE" ? "brand" : "warning"}>{L.sections[section]}</Pill>;
}

export function UrgencyPill({ urgency, L }: { urgency: string; L: CavalryAdminLabels }) {
  return <Pill tone={URGENCY_TONE[urgency] ?? "neutral"}>{L.urgencies[urgency] ?? urgency}</Pill>;
}

export function KindPill({ kind, L }: { kind: string; L: CavalryAdminLabels }) {
  return <Pill>{L.kinds[kind] ?? kind}</Pill>;
}

export function HeldPill({ reason, L }: { reason: string; L: CavalryAdminLabels }) {
  return <Pill tone="danger">{L.held[reason] ?? reason}</Pill>;
}

/** "City, Country" with the flag, or null. */
export function placeOf(r: { city: string | null; country: { name: string; emojiFlag: string | null } | null }): string | null {
  const parts = [r.city, r.country ? `${r.country.emojiFlag ? `${r.country.emojiFlag} ` : ""}${r.country.name}` : null].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

/* ── POST helper ───────────────────────────────────────────────── */

export type PostResult<D> = { ok: true; data: D } | { ok: false; error: string; status: number };

/** POST JSON; on failure the server's `{error}`, or `fallback`. */
export async function postJson<D>(url: string, body: unknown, fallback: string): Promise<PostResult<D>> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  const d = (await res?.json().catch(() => null)) as (D & { error?: string }) | null | undefined;
  if (!res?.ok || !d) return { ok: false, error: d?.error ?? fallback, status: res?.status ?? 0 };
  return { ok: true, data: d };
}

/* ── one report ────────────────────────────────────────────────── */

/**
 * A report on a help request or incident, with resolve and dismiss
 * (and an optional note) while it is open. "Take down" asks the page
 * for a reason first, so it goes through `onTakeDown`.
 */
export function ReportCard({
  report: r,
  L,
  request,
  canTakeDown,
  onTakeDown,
  onDone,
}: {
  report: AidReportLike;
  L: CavalryAdminLabels;
  /** In the queue: the request it is about, linked. */
  request?: AidQueueReport["request"];
  /** False once the request is already taken down. */
  canTakeDown: boolean;
  onTakeDown: () => void;
  /** After resolve or dismiss; `data` is the request's fresh detail. */
  onDone: (result: { ok: true; message: string; data: AidDetail } | { ok: false; error: string }) => void | Promise<void>;
}) {
  const t = useT();
  const [busy, setBusy] = useState<"resolve" | "dismiss" | null>(null);
  const [note, setNote] = useState("");

  const act = async (action: "resolve" | "dismiss") => {
    setBusy(action);
    const res = await postJson<AidDetail>(
      `/api/admin/cavalry/reports/${r.id}`,
      { action, ...(note.trim() && { reason: note.trim() }) },
      t("admin.cavalry.req.failed", "That didn't work. Try again."),
    );
    setBusy(null);
    if (!res.ok) {
      await onDone({ ok: false, error: res.error });
      return;
    }
    setNote("");
    await onDone({
      ok: true,
      data: res.data,
      message:
        action === "dismiss"
          ? t("admin.cavalry.req.reportDismissedToast", "Report dismissed.")
          : t("admin.cavalry.req.reportResolvedToast", "Report resolved."),
    });
  };

  const link = "text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline";
  const openLink = request && (
    <Link href={`/admin/cavalry/${request.id}`} className={link}>
      {t("admin.cavalry.req.openRequest", "Open the request")}
    </Link>
  );

  return (
    <Card>
      <CardBody className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-[color:var(--color-text-subtle)]">
          <Pill tone={r.reason === "UNSAFE" || r.reason === "PRIVACY" ? "danger" : "warning"}>
            {L.reportReasons[r.reason] ?? r.reason}
          </Pill>
          {request && <SectionPill section={request.section} L={L} />}
          {request && <StatusPill status={request.status} L={L} />}
          <span>
            {t("admin.cavalry.req.reportedBy", "Reported by {name}", { name: r.reporterName })}
            {" · "}
            <When iso={r.createdAt} withTime />
          </span>
        </div>

        {request && (
          <div>
            <Link
              href={`/admin/cavalry/${request.id}`}
              className="text-[14.5px] font-medium break-words hover:text-[color:var(--color-brand)] transition-colors"
            >
              {request.title}
            </Link>
            <p className="text-[12px] text-[color:var(--color-text-muted)]">
              {t("admin.cavalry.req.postedBy", "Posted by {name}", { name: request.authorNameSnapshot })}
            </p>
          </div>
        )}

        {r.notes ? (
          <p className="border-l-2 border-[color:var(--color-border)] pl-3 text-[12.5px] italic text-[color:var(--color-text-muted)] whitespace-pre-wrap break-words">
            {t("admin.cavalry.req.reporterSaid", "Reporter:")} “{r.notes}”
          </p>
        ) : (
          <p className="text-[12px] text-[color:var(--color-text-subtle)]">{t("admin.cavalry.req.noNotes", "No notes from the reporter.")}</p>
        )}

        {r.status === "OPEN" ? (
          <>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={1000}
              aria-label={t("admin.cavalry.req.reportNote", "Note")}
              placeholder={t("admin.cavalry.req.reportNotePlaceholder", "Note for the team (optional)")}
            />
            <div className="flex flex-wrap items-center gap-2">
              {openLink}
              <span className="flex-1" />
              <Button size="sm" variant="ghost" loading={busy === "dismiss"} disabled={!!busy} onClick={() => void act("dismiss")}>
                {t("admin.cavalry.req.dismiss", "Dismiss")}
              </Button>
              <Button size="sm" variant="secondary" loading={busy === "resolve"} disabled={!!busy} onClick={() => void act("resolve")}>
                {t("admin.cavalry.req.resolveReport", "Resolve")}
              </Button>
              {canTakeDown && (
                <Button size="sm" variant="danger" disabled={!!busy} onClick={onTakeDown}>
                  {t("admin.cavalry.req.takeDown", "Take down")}
                </Button>
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[12px] text-[color:var(--color-text-subtle)] flex-1 min-w-0 break-words">
              {L.reportStatuses[r.status]}
              {r.resolvedAt && (
                <>
                  {" · "}
                  <When iso={r.resolvedAt} withTime />
                </>
              )}
              {r.resolution && ` · ${r.resolution}`}
            </p>
            {openLink}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
