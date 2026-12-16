"use client";

/**
 * The pieces the Cavalry request pages share: the words for kinds,
 * urgencies, statuses and update roles, the card, the pills and the
 * "call the emergency number" banner for incidents.
 *
 * Rescue help requests and First Responders incident reports are one
 * table on the server (src/lib/aid-requests.ts); here they are the same
 * components with different words. LITERAL t() calls throughout, so
 * the string extractor can see every key (see lib/report-reasons.ts).
 */

import Link from "next/link";
import type { AidRequestCard, AidRequestDetail } from "@/lib/aid-requests";
import type { TFunction } from "@/lib/i18n-core";
import { timeAgo } from "@/lib/time-ago";
import { Img } from "@/components/ui/img";
import { useT } from "./locale-context";
import { SensitiveBadge, SensitiveGate } from "./sensitive-gate";

export type AidSection = AidRequestCard["section"];
export type AidUrgencyValue = AidRequestCard["urgency"];
export type AidStatusValue = AidRequestCard["status"];
export type AidEmergency = AidRequestDetail["emergency"];

export const AID_CARD =
  "rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] shadow-card";
export const AID_SECTION_LABEL =
  "text-[12px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-subtle)]";

/* ── words ──────────────────────────────────────────────────── */

export function sectionTitle(t: TFunction, section: AidSection): string {
  return section === "RESCUE"
    ? t("cavalry.req.sectionRescue", "Rescue")
    : t("cavalry.req.sectionResponders", "First Responders");
}

/** Every kind, with an emoji. Unknown kinds fall back to "Other". */
export function aidKindLabel(t: TFunction, kind: string): { label: string; emoji: string } {
  switch (kind) {
    case "FOOD":
      return { label: t("cavalry.req.kind.food", "Food"), emoji: "🍲" };
    case "SHELTER":
      return { label: t("cavalry.req.kind.shelter", "Shelter"), emoji: "🏠" };
    case "CLOTHING":
      return { label: t("cavalry.req.kind.clothing", "Clothing"), emoji: "🧥" };
    case "MEDICAL":
      return { label: t("cavalry.req.kind.medical", "Medical help"), emoji: "🩹" };
    case "ANIMAL":
      return { label: t("cavalry.req.kind.animal", "Animal in need"), emoji: "🐾" };
    case "TRANSPORT":
      return { label: t("cavalry.req.kind.transport", "Transport"), emoji: "🚗" };
    case "SUPPLIES":
      return { label: t("cavalry.req.kind.supplies", "Supplies"), emoji: "📦" };
    case "COMMUNITY":
      return { label: t("cavalry.req.kind.community", "Community help"), emoji: "🤝" };
    case "ELDERLY":
      return { label: t("cavalry.req.kind.elderly", "Older person in need"), emoji: "🧓" };
    case "NATURAL_DISASTER":
      return { label: t("cavalry.req.kind.naturalDisaster", "Natural disaster"), emoji: "🌪️" };
    case "ACCIDENT":
      return { label: t("cavalry.req.kind.accident", "Accident"), emoji: "🚧" };
    case "FIRE":
      return { label: t("cavalry.req.kind.fire", "Fire"), emoji: "🔥" };
    case "MEDICAL_EMERGENCY":
      return { label: t("cavalry.req.kind.medicalEmergency", "Medical emergency"), emoji: "🚑" };
    case "ANIMAL_EMERGENCY":
      return { label: t("cavalry.req.kind.animalEmergency", "Animal emergency"), emoji: "🐾" };
    case "MISSING_PERSON":
      return { label: t("cavalry.req.kind.missingPerson", "Missing person"), emoji: "🔎" };
    case "RESCUE_OPERATION":
      return { label: t("cavalry.req.kind.rescueOperation", "Emergency rescue operation"), emoji: "🛟" };
    case "COMMUNITY_SAFETY":
      return { label: t("cavalry.req.kind.communitySafety", "Community safety"), emoji: "🛡️" };
    case "PUBLIC_UPDATE":
      return { label: t("cavalry.req.kind.publicUpdate", "Public update"), emoji: "📢" };
    case "CRIME":
      return { label: t("cavalry.req.kind.crimeGangs", "Street crime or gangs"), emoji: "🚨" };
    case "CORRUPTION":
      return { label: t("cavalry.req.kind.corruption", "Corruption"), emoji: "⚖️" };
    default:
      return { label: t("cavalry.req.kind.other", "Other"), emoji: "•" };
  }
}

export function urgencyLabel(t: TFunction, u: AidUrgencyValue): string {
  switch (u) {
    case "LOW":
      return t("cavalry.req.urgency.low", "Low");
    case "MEDIUM":
      return t("cavalry.req.urgency.medium", "Medium");
    case "HIGH":
      return t("cavalry.req.urgency.high", "High");
    default:
      return t("cavalry.req.urgency.critical", "Critical");
  }
}

export function aidStatusLabel(t: TFunction, s: AidStatusValue): string {
  switch (s) {
    case "PENDING":
      return t("cavalry.req.status.pending", "Waiting for a moderator");
    case "OPEN":
      return t("cavalry.req.status.open", "Open");
    case "IN_PROGRESS":
      return t("cavalry.req.status.inProgress", "In progress");
    case "RESOLVED":
      return t("cavalry.req.status.resolved", "Resolved");
    case "CLOSED":
      return t("cavalry.req.status.closed", "Closed");
    default:
      return t("cavalry.req.status.removed", "Taken down");
  }
}

export function updateRoleLabel(t: TFunction, role: string): string {
  switch (role) {
    case "AUTHOR":
      return t("cavalry.req.role.author", "Author");
    case "VOLUNTEER":
      return t("cavalry.req.role.volunteer", "Volunteer");
    case "RESPONDER":
      return t("cavalry.req.role.responder", "Verified responder");
    case "ORGANIZATION":
      return t("cavalry.req.role.organization", "Verified organisation");
    default:
      return t("cavalry.req.role.admin", "World We Care team");
  }
}

/** "Lisbon, 🇵🇹 Portugal", or null when neither is known. */
export function placeLabel(card: Pick<AidRequestCard, "city" | "country">): string | null {
  const country = card.country ? `${card.country.emojiFlag ? `${card.country.emojiFlag} ` : ""}${card.country.name}` : "";
  const parts = [card.city ?? "", country].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

/* ── pills ──────────────────────────────────────────────────── */

const PILL = "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold";

export function UrgencyPill({ urgency }: { urgency: AidUrgencyValue }) {
  const t = useT();
  const tone =
    urgency === "CRITICAL"
      ? "bg-[color:var(--color-danger)] text-[color:var(--color-on-danger)]"
      : urgency === "HIGH"
        ? "bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)]"
        : urgency === "MEDIUM"
          ? "bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)]"
          : "bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-muted)]";
  return <span className={`${PILL} ${tone}`}>{urgencyLabel(t, urgency)}</span>;
}

export function AidStatusPill({ status }: { status: AidStatusValue }) {
  const t = useT();
  const tone =
    status === "OPEN"
      ? "bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]"
      : status === "IN_PROGRESS"
        ? "bg-[color:var(--color-accent-soft)] text-[color:var(--color-accent-ink)]"
        : status === "RESOLVED"
          ? "bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)]"
          : status === "PENDING"
            ? "bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)]"
            : status === "REMOVED"
              ? "bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)]"
              : "bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-muted)]";
  return <span className={`${PILL} ${tone}`}>{aidStatusLabel(t, status)}</span>;
}

export function KindChip({ kind }: { kind: string }) {
  const t = useT();
  const k = aidKindLabel(t, kind);
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[color:var(--color-surface-muted)] px-2 py-0.5 text-[11.5px] font-medium text-[color:var(--color-text-muted)]">
      <span aria-hidden>{k.emoji}</span>
      {k.label}
    </span>
  );
}

/* ── the emergency banner for incidents ─────────────────────── */

/**
 * Shown first on every First Responders page: World We Care is not an
 * emergency service, and an incident report must never look like a
 * substitute for calling one.
 */
export function IncidentEmergencyBanner({ emergency }: { emergency: AidEmergency }) {
  const t = useT();
  const numbers = emergency.fallback
    ? [emergency.general, emergency.alternate].filter((n): n is string => !!n)
    : [emergency.general];
  return (
    <section
      role="alert"
      aria-label={t("cavalry.req.emergencyLabel", "Emergency number")}
      className="mb-4 rounded-2xl border border-[color:var(--color-danger-soft)] bg-[color:var(--color-danger-soft)] p-4 sm:p-5"
    >
      <p className="text-[16px] font-semibold leading-snug tracking-[-0.01em] text-[color:var(--color-danger-ink)] sm:text-[18px]">
        {emergency.fallback ? (
          t(
            "cavalry.req.emergencyFallback",
            "If anyone is in danger, call your local emergency number now (112 or 911 in most countries).",
          )
        ) : (
          <>
            {t("cavalry.req.emergencyCallPrefix", "If anyone is in danger, call")}{" "}
            <a href={`tel:${emergency.general}`} className="whitespace-nowrap underline underline-offset-2">
              {emergency.general}
            </a>{" "}
            {t("cavalry.req.emergencyCallSuffix", "now.")}
          </>
        )}
      </p>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        {numbers.map((n) => (
          <a
            key={n}
            href={`tel:${n}`}
            className="inline-flex h-9 items-center rounded-full bg-[color:var(--color-danger)] px-4 text-[13.5px] font-semibold tabular-nums text-[color:var(--color-on-danger)] transition-opacity hover:opacity-90"
          >
            {t("cavalry.req.emergencyCallN", "Call {n}", { n })}
          </a>
        ))}
      </div>
      <p className="mt-2.5 text-[12.5px] leading-relaxed text-[color:var(--color-danger-ink)]">
        {t("cavalry.req.notAService", "World We Care is not an emergency service.")}
      </p>
    </section>
  );
}

/* ── the card ───────────────────────────────────────────────── */

export function AidCard({ item, compact = false }: { item: AidRequestCard; compact?: boolean }) {
  const t = useT();
  const place = placeLabel(item);
  const incident = item.section === "FIRST_RESPONDERS";
  const helpers =
    item.volunteersNeeded > 0
      ? incident
        ? t("cavalry.req.respondersOf", "{n} of {needed} responders", { n: item.volunteerCount, needed: item.volunteersNeeded })
        : t("cavalry.req.volunteersOf", "{n} of {needed} volunteers", { n: item.volunteerCount, needed: item.volunteersNeeded })
      : item.volunteerCount > 0
        ? incident
          ? t("cavalry.req.nResponders", "{n} responding", { n: item.volunteerCount })
          : t("cavalry.req.nVolunteers", "{n} helping", { n: item.volunteerCount })
        : null;
  const updates =
    item.updateCount === 1
      ? t("cavalry.req.oneUpdate", "1 update")
      : item.updateCount > 1
        ? t("cavalry.req.nUpdates", "{n} updates", { n: item.updateCount })
        : null;

  return (
    <Link
      href={`/cavalry/requests/${item.id}`}
      className={`${AID_CARD} group flex gap-3 p-4 transition-all hover:border-[color:var(--color-border-strong)] hover:shadow-[var(--shadow-card)]`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <KindChip kind={item.kind} />
          <UrgencyPill urgency={item.urgency} />
          {item.status !== "OPEN" && <AidStatusPill status={item.status} />}
          {item.sensitive && <SensitiveBadge />}
        </div>
        <p className="mt-1.5 text-[14.5px] font-semibold leading-snug tracking-[-0.01em] group-hover:text-[color:var(--color-brand)]">
          {item.title}
        </p>
        {!compact && item.excerpt && (
          <p className="mt-1 text-[13px] leading-snug text-[color:var(--color-text-muted)] line-clamp-2">{item.excerpt}</p>
        )}
        <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-[color:var(--color-text-subtle)]">
          {place && <span>{place}</span>}
          {place && <span aria-hidden>·</span>}
          {typeof item.distanceKm === "number" && (
            <>
              <span className="tabular-nums">
                {item.distanceKm < 1
                  ? t("cavalry.req.distanceUnder1", "Under 1 km away")
                  : t("cavalry.req.distanceKm", "About {km} km away", { km: Math.round(item.distanceKm) })}
              </span>
              <span aria-hidden>·</span>
            </>
          )}
          <span>{timeAgo(t, item.createdAt)}</span>
          {helpers && (
            <>
              <span aria-hidden>·</span>
              <span className="tabular-nums">{helpers}</span>
            </>
          )}
          {updates && (
            <>
              <span aria-hidden>·</span>
              <span className="tabular-nums">{updates}</span>
            </>
          )}
        </p>
      </div>
      {item.photoUrl && (
        <SensitiveGate gate={item.contentGate} variant="thumb">
          <Img
            src={item.photoUrl}
            alt=""
            variant="thumb"
            className={`shrink-0 rounded-[12px] border border-[color:var(--color-border-soft)] object-cover ${compact ? "h-14 w-14" : "h-20 w-20 sm:h-24 sm:w-24"}`}
          />
        </SensitiveGate>
      )}
    </Link>
  );
}
