"use client";

/**
 * /cavalry: the Rescue and First Responders hub.
 *
 * Top to bottom: the emergency number (someone in danger comes first),
 * a box each for Rescue and First Responders that opens its own page
 * (/cavalry/rescue, /cavalry/responders), then help requests, incident
 * reports, the Cavalry chat rooms and the verified organisations.
 *
 * A view over things that live elsewhere (live categories with a
 * section, CAVALRY chat rooms, approved verifications), so every tile
 * links out to the page that owns it. Readable signed out: somebody
 * looking for help should meet the emergency number, not a login wall.
 *
 * Seeded from the server and refreshed on the same 30-second timer as
 * /live, because a list of what is on air that is a minute stale is
 * wrong rather than merely old.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { CavalryHub } from "@/lib/cavalry";
import { verificationLabels } from "@/lib/verification-labels";
import { Img } from "@/components/ui/img";
import { PageHeading } from "./page-heading";
import { useT } from "./locale-context";
import { AidCard } from "./aid-parts";
import { DonateButton } from "./donate-button";

type Section = CavalryHub["sections"][number];

export const CARD =
  "rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] shadow-card";
export const SECTION_LABEL =
  "text-[12px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-subtle)]";

export function CavalryClient({
  initial,
  countryHint,
}: {
  initial: CavalryHub;
  /** ISO2 the server used for the emergency number; sent again on refresh. */
  countryHint: string | null;
}) {
  const t = useT();
  const [hub, setHub] = useState<CavalryHub>(initial);

  const load = useCallback(async () => {
    const qs = countryHint ? `?country=${encodeURIComponent(countryHint)}` : "";
    const res = await fetch(`/api/user/cavalry${qs}`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const d = (await res.json().catch(() => null)) as CavalryHub | null;
    if (d?.sections) setHub(d);
  }, [countryHint]);

  useEffect(() => {
    const timer = setInterval(() => void load(), 30_000);
    return () => clearInterval(timer);
  }, [load]);

  const { me } = hub;

  return (
    <>
      <PageHeading
        title={t("cavalry.title", "Cavalry")}
        intro={t(
          "cavalry.intro",
          "Rescue and first responders: live help, verified people and the organisations doing the work.",
        )}
      />

      <EmergencyBanner emergency={hub.emergency} />

      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {hub.sections.map((s) => (
          <SectionDoor key={s.section} section={s} responderCount={hub.responderCount} />
        ))}
      </div>

      {hub.sections.map((s) => (
        <HubRequests key={s.section} section={s} signedIn={me.signedIn} />
      ))}

      <Rooms rooms={hub.rooms} cavalryVerified={me.cavalryVerified} signedIn={me.signedIn} />

      <Organizations organizations={hub.organizations} responderCount={hub.responderCount} signedIn={hub.me.signedIn} />

      {!me.signedIn ? <SignInPrompt /> : !me.cavalryVerified ? <GetVerifiedCard /> : null}
    </>
  );
}

/* ── emergency numbers ───────────────────────────────────────── */

export function EmergencyBanner({ emergency }: { emergency: CavalryHub["emergency"] }) {
  const t = useT();
  const extras: Array<{ label: string; number: string }> = [];
  if (!emergency.fallback) {
    if (emergency.police) extras.push({ label: t("cavalry.emergency.police", "Police"), number: emergency.police });
    if (emergency.ambulance)
      extras.push({ label: t("cavalry.emergency.ambulance", "Ambulance"), number: emergency.ambulance });
    if (emergency.fire) extras.push({ label: t("cavalry.emergency.fire", "Fire"), number: emergency.fire });
  }

  return (
    <section
      aria-label={t("cavalry.emergency.label", "Emergency numbers")}
      className="mb-6 rounded-2xl border border-[color:var(--color-danger-soft)] bg-[color:var(--color-danger-soft)] p-4 sm:p-5"
    >
      <p className="text-[16px] font-semibold leading-snug tracking-[-0.01em] text-[color:var(--color-danger-ink)] sm:text-[18px]">
        {emergency.fallback ? (
          t(
            "cavalry.emergency.fallback",
            "In danger right now? Call your local emergency number (112 or 911 in most countries).",
          )
        ) : (
          <>
            {t("cavalry.emergency.callPrefix", "In danger right now? Call")}{" "}
            <a href={`tel:${emergency.general}`} className="whitespace-nowrap underline underline-offset-2">
              {emergency.general}
            </a>
          </>
        )}
      </p>

      {emergency.fallback && (
        <div className="mt-2 flex flex-wrap gap-2">
          {[emergency.general, emergency.alternate].filter((n): n is string => !!n).map((n) => (
            <a
              key={n}
              href={`tel:${n}`}
              className="inline-flex h-9 items-center rounded-full bg-[color:var(--color-danger)] px-4 text-[13.5px] font-semibold tabular-nums text-[color:var(--color-on-danger)] transition-opacity hover:opacity-90"
            >
              {t("cavalry.emergency.callN", "Call {n}", { n })}
            </a>
          ))}
        </div>
      )}

      {extras.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[color:var(--color-danger-ink)]">
          {extras.map((e) => (
            <span key={e.label}>
              {e.label}{" "}
              <a href={`tel:${e.number}`} className="font-semibold tabular-nums underline underline-offset-2">
                {e.number}
              </a>
            </span>
          ))}
        </p>
      )}

      <p className="mt-2.5 text-[12.5px] leading-relaxed text-[color:var(--color-danger-ink)]">
        {t(
          "cavalry.emergency.notAService",
          "World We Care is not an emergency service. If someone's life is at risk, call the emergency number first.",
        )}
      </p>
    </section>
  );
}

/* ── Rescue / First responders ───────────────────────────────── */

/** Where each section's page lives. */
export function sectionHref(section: Section["section"]): string {
  return section === "RESCUE" ? "/cavalry/rescue" : "/cavalry/responders";
}

/**
 * One of the two big boxes on the hub. The whole box is the link: it
 * says what the section is for and what is happening in it right now.
 */
function SectionDoor({ section, responderCount }: { section: Section; responderCount: number }) {
  const t = useT();
  const rescue = section.section === "RESCUE";
  const live = section.categories.reduce((n, c) => n + c.liveCount, 0);
  const open = section.requests.open;
  const facts = [
    live === 1 ? t("cavalry.door.oneLive", "1 live now") : t("cavalry.door.nLive", "{n} live now", { n: live }),
    rescue
      ? open === 1
        ? t("cavalry.req.hubOneOpenRequest", "1 open help request")
        : t("cavalry.req.hubNOpenRequests", "{n} open help requests", { n: open })
      : open === 1
        ? t("cavalry.req.hubOneOpenIncident", "1 open incident")
        : t("cavalry.req.hubNOpenIncidents", "{n} open incidents", { n: open }),
    ...(rescue
      ? []
      : [
          responderCount === 1
            ? t("cavalry.oneResponder", "1 verified first responder")
            : t("cavalry.nResponders", "{count} verified first responders", { count: responderCount }),
        ]),
  ];
  return (
    <Link
      href={sectionHref(section.section)}
      className={`${CARD} group relative flex flex-col overflow-hidden p-5 transition-all hover:border-[color:var(--color-brand)] hover:shadow-elevated sm:p-6`}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full opacity-60 blur-2xl"
        style={{ background: rescue ? "var(--color-brand-soft)" : "var(--color-danger-soft)" }}
      />
      <span className="relative flex items-center gap-3">
        <span
          aria-hidden
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-[24px]"
          style={{ background: rescue ? "var(--color-brand-soft)" : "var(--color-danger-soft)" }}
        >
          {rescue ? "🛟" : "🚑"}
        </span>
        <span className="text-[20px] font-semibold tracking-[-0.015em] group-hover:text-[color:var(--color-brand)]">
          {rescue ? t("cavalry.rescue.title", "Rescue") : t("cavalry.responders.titleFull", "First Responders")}
        </span>
      </span>
      <span className="relative mt-3 block text-[13.5px] leading-relaxed text-[color:var(--color-text-muted)]">
        {rescue
          ? t(
              "cavalry.door.rescueBlurb",
              "Helping homeless people, food distribution, feeding and rescuing animals, and supporting vulnerable people and families.",
            )
          : t(
              "cavalry.door.respondersBlurb",
              "Disasters, accidents, emergency rescue and community safety, with verified responders and reports anyone can make.",
            )}
      </span>
      <span className="relative mt-4 flex flex-wrap gap-1.5">
        {facts.map((f) => (
          <span
            key={f}
            className="rounded-full bg-[color:var(--color-surface-muted)] px-2.5 py-1 text-[12px] font-medium tabular-nums text-[color:var(--color-text-muted)]"
          >
            {f}
          </span>
        ))}
      </span>
      <span className="relative mt-auto inline-flex items-center gap-1.5 pt-5 text-[13.5px] font-semibold text-[color:var(--color-brand)]">
        {rescue ? t("cavalry.door.openRescue", "Open Rescue") : t("cavalry.door.openResponders", "Open First Responders")}
        <span aria-hidden className="transition-transform group-hover:translate-x-0.5">&rarr;</span>
      </span>
    </Link>
  );
}

/** "Help requests" or "Incident reports" on the hub: its own heading, the way to add one, and the most urgent few. */
function HubRequests({ section, signedIn }: { section: Section; signedIn: boolean }) {
  const t = useT();
  const rescue = section.section === "RESCUE";
  const newHref = `/cavalry/requests/new?section=${section.section}`;
  return (
    <section className="mb-8">
      <header className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-[17px] font-semibold tracking-[-0.01em]">
            {rescue ? t("cavalry.hub.helpRequests", "Help requests") : t("cavalry.hub.incidentReports", "Incident reports")}
          </h2>
          <p className="mt-0.5 max-w-[62ch] text-[13px] text-[color:var(--color-text-muted)]">
            {rescue
              ? t("cavalry.hub.helpRequestsBlurb", "People, families and animals who need a hand, and the volunteers helping.")
              : t(
                  "cavalry.hub.incidentReportsBlurb",
                  "Incidents members have reported. Verified responders can respond; anyone can report.",
                )}
          </p>
        </div>
        <Link
          href={signedIn ? newHref : `/login?next=${encodeURIComponent(newHref)}`}
          className="inline-flex h-9 items-center rounded-full bg-[color:var(--color-brand)] px-4 text-[13px] font-semibold text-[color:var(--color-on-brand)] transition-colors hover:bg-[color:var(--color-brand-hover)]"
        >
          {rescue ? t("cavalry.req.askForHelp", "Ask for help") : t("cavalry.req.reportIncident", "Report an incident")}
        </Link>
      </header>
      <SectionRequests section={section} />
    </section>
  );
}

/** Open help requests (Rescue) or incidents (First Responders): the count, the most urgent few, and "See all". */
export function SectionRequests({ section }: { section: Section }) {
  const t = useT();
  const rescue = section.section === "RESCUE";
  const { open, recent } = section.requests;
  return (
    <div className="mb-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className={SECTION_LABEL}>
          {rescue
            ? open === 1
              ? t("cavalry.req.hubOneOpenRequest", "1 open help request")
              : t("cavalry.req.hubNOpenRequests", "{n} open help requests", { n: open })
            : open === 1
              ? t("cavalry.req.hubOneOpenIncident", "1 open incident")
              : t("cavalry.req.hubNOpenIncidents", "{n} open incidents", { n: open })}
        </h3>
        <Link
          href={`/cavalry/requests?section=${section.section}`}
          className="text-[13px] font-medium text-[color:var(--color-brand)] hover:underline"
        >
          {t("cavalry.req.seeAll", "See all")}
        </Link>
      </div>
      {recent.length === 0 ? (
        <div className={`${CARD} p-6 text-center`}>
          <p className="text-[13.5px] text-[color:var(--color-text-muted)]">
            {rescue
              ? t("cavalry.req.hubNoRequests", "No open help requests right now.")
              : t("cavalry.req.hubNoIncidents", "No open incidents right now.")}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {recent.map((r) => (
            <AidCard key={r.id} item={r} compact />
          ))}
        </div>
      )}
    </div>
  );
}

/* ── chat rooms ──────────────────────────────────────────────── */

function Rooms({
  rooms,
  cavalryVerified,
  signedIn,
}: {
  rooms: CavalryHub["rooms"];
  cavalryVerified: boolean;
  signedIn: boolean;
}) {
  const t = useT();
  return (
    <section className="mb-8">
      <header className="mb-3">
        <h2 className="text-[17px] font-semibold tracking-[-0.01em]">{t("cavalry.rooms.title", "Cavalry chat rooms")}</h2>
        <p className="mt-0.5 max-w-[62ch] text-[13px] text-[color:var(--color-text-muted)]">
          {signedIn && cavalryVerified
            ? t("cavalry.rooms.blurbVerified", "Coordinate with other verified responders and organisations.")
            : t(
                "cavalry.rooms.blurb",
                "Where verified responders and organisations coordinate. Joining needs verification.",
              )}
        </p>
      </header>
      {rooms.length === 0 ? (
        <div className={`${CARD} p-6 text-center`}>
          <p className="text-[13.5px] text-[color:var(--color-text-muted)]">
            {t("cavalry.rooms.none", "No Cavalry rooms yet.")}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {rooms.map((r) => (
            <Link
              key={r.slug}
              href={`/chatrooms/${encodeURIComponent(r.slug)}`}
              className="group flex items-start gap-3 rounded-[16px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-4 transition-all hover:border-[color:var(--color-border-strong)] hover:shadow-[var(--shadow-card)]"
            >
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] text-[20px]"
                style={{ background: r.color ? `${r.color}1a` : "var(--color-brand-soft)" }}
              >
                {r.emoji ?? "💬"}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14.5px] font-semibold tracking-[-0.01em]">{r.name}</p>
                {r.description && (
                  <p className="mt-1 text-[12.5px] leading-snug text-[color:var(--color-text-muted)] line-clamp-2">
                    {r.description}
                  </p>
                )}
                <p className="mt-1.5 text-[11.5px] tabular-nums text-[color:var(--color-text-subtle)]">
                  {r.memberCount.toLocaleString()}{" "}
                  {r.memberCount === 1 ? t("chat.member", "member") : t("chat.members", "members")}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

/* ── verified organisations ──────────────────────────────────── */

export function Organizations({
  organizations,
  responderCount,
  signedIn = false,
}: {
  organizations: CavalryHub["organizations"];
  responderCount: number | null;
  /** For the Donate button on each card (PDF 3.1: donations to verified organisations). */
  signedIn?: boolean;
}) {
  const t = useT();
  const labels = verificationLabels(t);
  const typeLabel = (v: string | null) =>
    v ? ((labels.options as Record<string, string>)[v] ?? null) : null;

  return (
    <section className="mb-8">
      <header className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-[17px] font-semibold tracking-[-0.01em]">
            {t("cavalry.orgs.title", "Verified organisations")}
          </h2>
          <p className="mt-0.5 max-w-[62ch] text-[13px] text-[color:var(--color-text-muted)]">
            {t("cavalry.orgs.blurb", "Rescue groups, shelters and charities the team has checked.")}
          </p>
        </div>
        {responderCount !== null && (
          <p className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--color-success-soft)] px-3 py-1 text-[12.5px] font-medium tabular-nums text-[color:var(--color-success-ink)]">
            {responderCount === 1
              ? t("cavalry.oneResponder", "1 verified first responder")
              : t("cavalry.nResponders", "{count} verified first responders", {
                  count: responderCount.toLocaleString(),
                })}
          </p>
        )}
      </header>

      {organizations.length === 0 ? (
        <div className={`${CARD} p-6 text-center`}>
          <p className="text-[13.5px] text-[color:var(--color-text-muted)]">
            {t("cavalry.orgs.none", "No verified organisations yet.")}
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {organizations.map((o) => {
            const type = typeLabel(o.orgType);
            return (
              <li key={o.userId} className={`${CARD} flex items-start gap-3 p-4`}>
                {o.avatarUrl ? (
                  <Img src={o.avatarUrl} alt="" variant="thumb" className="h-10 w-10 shrink-0 rounded-full object-cover" />
                ) : (
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[color:var(--color-brand-soft)] text-[14px] font-semibold text-[color:var(--color-brand-ink)]">
                    {o.name.trim().charAt(0).toUpperCase() || "?"}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/u/${o.userId}`}
                    className="block truncate text-[14px] font-semibold tracking-[-0.01em] hover:text-[color:var(--color-brand)]"
                  >
                    {o.name}
                  </Link>
                  {(type || o.country) && (
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12px] text-[color:var(--color-text-muted)]">
                      {type && <span>{type}</span>}
                      {type && o.country && <span aria-hidden>·</span>}
                      {o.country && (
                        <span>
                          {o.country.emojiFlag && <span aria-hidden>{o.country.emojiFlag} </span>}
                          {o.country.name}
                        </span>
                      )}
                    </p>
                  )}
                  {o.website && (
                    <a
                      href={o.website}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="mt-1 inline-flex max-w-full truncate text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline"
                    >
                      {hostOf(o.website)}
                    </a>
                  )}
                  <div className="mt-2">
                    <DonateButton recipientUserId={o.userId} causeLabel={o.name} signedIn={signedIn} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/* ── the call to action at the foot ──────────────────────────── */

export function GetVerifiedCard() {
  const t = useT();
  return (
    <div className={`${CARD} p-6 sm:p-8`}>
      <h2 className="text-[17px] font-semibold tracking-[-0.01em]">
        {t("cavalry.verify.title", "Are you a first responder or a rescue organisation?")}
      </h2>
      <p className="mt-1 max-w-[62ch] text-[13.5px] leading-relaxed text-[color:var(--color-text-muted)]">
        {t(
          "cavalry.verify.blurb",
          "Get verified to go live in the First Responders section, join the Cavalry rooms and, for organisations, receive donations for rescue work.",
        )}
      </p>
      <Link
        href="/settings/verification"
        className="mt-4 inline-flex h-10 items-center rounded-full bg-[color:var(--color-brand)] px-5 text-[13.5px] font-semibold text-[color:var(--color-on-brand)] transition-colors hover:bg-[color:var(--color-brand-hover)]"
      >
        {t("cavalry.getVerified", "Get verified")}
      </Link>
    </div>
  );
}

export function SignInPrompt({ next: back = "/cavalry" }: { next?: string } = {}) {
  const t = useT();
  const next = encodeURIComponent(back);
  return (
    <div className={`${CARD} p-6 text-center sm:p-8`}>
      <h2 className="text-[17px] font-semibold tracking-[-0.01em]">
        {t("cavalry.signIn.title", "Want to help, or to go live?")}
      </h2>
      <p className="mx-auto mt-1 max-w-[52ch] text-[13.5px] leading-relaxed text-[color:var(--color-text-muted)]">
        {t(
          "cavalry.signIn.blurb",
          "Sign in to watch broadcasts, and to apply for verification as a first responder or rescue organisation.",
        )}
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
        <Link
          href={`/login?next=${next}`}
          className="inline-flex h-11 items-center justify-center rounded-full bg-[color:var(--color-brand)] px-6 text-[14px] font-semibold text-[color:var(--color-on-brand)] transition-opacity hover:opacity-90"
        >
          {t("header.signIn", "Sign in")}
        </Link>
        <Link
          href="/signup"
          className="inline-flex h-11 items-center justify-center rounded-full border border-[color:var(--color-border)] px-6 text-[14px] font-semibold transition-colors hover:border-[color:var(--color-brand)]"
        >
          {t("landing.createAccount", "Create an account")}
        </Link>
      </div>
    </div>
  );
}
