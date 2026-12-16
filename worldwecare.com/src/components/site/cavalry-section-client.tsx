"use client";

/**
 * /cavalry/rescue and /cavalry/responders: one Cavalry section's own
 * page, built from the requirement (PDF 3.1 Rescue, 3.2 First
 * Responders).
 *
 * Rescue: ask for help or post a volunteer opportunity, the four areas
 * the section is for, what is live, help requests (also in the viewer's
 * country), volunteer opportunities, the member's own activity, and
 * where donations to verified work go.
 *
 * First Responders: safety first (call the emergency number, never
 * confront anyone), report an incident, the eight kinds of incident,
 * the member's responder profile with its "Available now" switch (or
 * how to become one), what is live, open incidents, the verified
 * responders, and who may do what.
 *
 * Readable signed out, like the hub. Refreshed every 30 seconds.
 */

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CavalryResponder, CavalrySectionPage } from "@/lib/cavalry";
import { verificationLabels } from "@/lib/verification-labels";
import { Img } from "@/components/ui/img";
import { PageHeading } from "./page-heading";
import { useT } from "./locale-context";
import { AidCard, aidKindLabel } from "./aid-parts";
import {
  CARD,
  EmergencyBanner,
  GetVerifiedCard,
  Organizations,
  SECTION_LABEL,
  SectionRequests,
  SignInPrompt,
} from "./cavalry-client";
import { LiveSectionRow } from "./live-clients";
import { AidCompletedBlock } from "./aid-completed";

type TFn = ReturnType<typeof useT>;

const PRIMARY =
  "inline-flex h-10 items-center justify-center rounded-full bg-[color:var(--color-brand)] px-5 text-[13.5px] font-semibold text-[color:var(--color-on-brand)] transition-colors hover:bg-[color:var(--color-brand-hover)]";
const SECONDARY =
  "inline-flex h-10 items-center justify-center rounded-full border border-[color:var(--color-border)] px-5 text-[13.5px] font-semibold transition-colors hover:border-[color:var(--color-brand)] hover:text-[color:var(--color-brand)]";

/** Where the API lives for each page. */
const API = { RESCUE: "rescue", FIRST_RESPONDERS: "responders" } as const;

export function CavalrySectionClient({
  initial,
  countryHint,
}: {
  initial: CavalrySectionPage;
  countryHint: string | null;
}) {
  const t = useT();
  const [page, setPage] = useState<CavalrySectionPage>(initial);
  const rescue = page.section === "RESCUE";

  const load = useCallback(async () => {
    const qs = countryHint ? `?country=${encodeURIComponent(countryHint)}` : "";
    const res = await fetch(`/api/user/cavalry/section/${API[initial.section]}${qs}`, { cache: "no-store" }).catch(
      () => null,
    );
    if (!res?.ok) return;
    const d = (await res.json().catch(() => null)) as CavalrySectionPage | null;
    if (d?.view) setPage(d);
  }, [countryHint, initial.section]);

  useEffect(() => {
    const timer = setInterval(() => void load(), 30_000);
    return () => clearInterval(timer);
  }, [load]);

  return (
    <>
      <Link
        href="/cavalry"
        className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-[color:var(--color-text-muted)] transition-colors hover:text-[color:var(--color-brand)]"
      >
        <span aria-hidden>&larr;</span> {t("cavalry.section.back", "Cavalry")}
      </Link>
      <PageHeading
        title={rescue ? t("cavalry.rescue.title", "Rescue") : t("cavalry.responders.titleFull", "First Responders")}
        intro={
          rescue
            ? t(
                "cavalry.rescue.pageIntro",
                "Humanitarian help for people and animals in distress: homeless people, food, animals and vulnerable families.",
              )
            : t(
                "cavalry.responders.pageIntro",
                "Emergency response, disaster help and community safety. Anyone can report an incident; verified responders take part.",
              )
        }
      />
      {rescue ? <RescueBody page={page} reload={load} /> : <RespondersBody page={page} reload={load} />}
    </>
  );
}

/* ── shared pieces ───────────────────────────────────────────── */

function Block({
  title,
  blurb,
  action,
  children,
}: {
  title: string;
  blurb?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="mb-9">
      <header className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[17px] font-semibold tracking-[-0.01em]">{title}</h2>
          {blurb && <p className="mt-0.5 max-w-[62ch] text-[13px] text-[color:var(--color-text-muted)]">{blurb}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

function SeeAll({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="text-[13px] font-semibold text-[color:var(--color-brand)] hover:underline">
      {label}
    </Link>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className={`${CARD} p-6 text-center`}>
      <p className="text-[13.5px] text-[color:var(--color-text-muted)]">{text}</p>
    </div>
  );
}

function signInFirst(signedIn: boolean, href: string): string {
  return signedIn ? href : `/login?next=${encodeURIComponent(href)}`;
}

function RequestGrid({ items }: { items: CavalrySectionPage["local"]["items"] }) {
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      {items.map((r) => (
        <AidCard key={r.id} item={r} compact />
      ))}
    </div>
  );
}

/**
 * The kinds a section is for, as tiles: what each covers, how many are
 * open, and links to see them or to add one.
 */
/** Per tile kind: its live category, how many are on air and whether the viewer may go live there. */
function tileLive(page: CavalrySectionPage): TileLive {
  const out: TileLive = {};
  for (const [kind, l] of Object.entries(page.liveByKind)) {
    const c = page.view.categories.find((x) => x.slug === l.slug);
    out[kind] = { ...l, canBroadcast: c?.canBroadcast ?? null };
  }
  return out;
}
type TileLive = Record<string, { slug: string; liveCount: number; canBroadcast: boolean | null }>;

function KindTiles({
  section,
  tiles,
  openByKind,
  live,
  signedIn,
}: {
  section: CavalrySectionPage["section"];
  /** `title` overrides the kind's own name (Rescue's four focus areas). */
  tiles: Array<{ kind: string; blurb: string; title?: string }>;
  openByKind: Record<string, number>;
  live: TileLive;
  signedIn: boolean;
}) {
  const t = useT();
  const rescue = section === "RESCUE";
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {tiles.map(({ kind, blurb, title }) => {
        const k = aidKindLabel(t, kind);
        const open = openByKind[kind] ?? 0;
        const l = live[kind];
        return (
          <li key={kind} className={`${CARD} flex flex-col p-4`}>
            <span className="flex items-center gap-2.5">
              <span
                aria-hidden
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--color-surface-muted)] text-[19px]"
              >
                {k.emoji}
              </span>
              <span className="min-w-0 flex-1 text-[14.5px] font-semibold leading-snug tracking-[-0.01em]">{title ?? k.label}</span>
              {l && l.liveCount > 0 && (
                <Link
                  href={`/live?category=${encodeURIComponent(l.slug)}`}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[color:var(--color-danger-soft)] px-2.5 py-1 text-[11.5px] font-semibold text-[color:var(--color-danger-ink)] hover:underline"
                >
                  <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-[color:var(--color-danger)]" />
                  {t("cavalry.section.nLive", "{n} live", { n: l.liveCount })}
                </Link>
              )}
            </span>
            <span className="mt-2 block flex-1 text-[12.5px] leading-relaxed text-[color:var(--color-text-muted)]">
              {blurb}
            </span>
            <span className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[color:var(--color-border-soft)] pt-3 text-[12.5px]">
              <Link
                href={`/cavalry/requests?section=${section}&kind=${kind}`}
                className="font-semibold tabular-nums text-[color:var(--color-brand)] hover:underline"
              >
                {rescue
                  ? open === 1
                    ? t("cavalry.section.oneOpenRequest", "1 open request")
                    : t("cavalry.section.nOpenRequests", "{n} open requests", { n: open })
                  : open === 1
                    ? t("cavalry.section.oneOpenIncident", "1 open report")
                    : t("cavalry.section.nOpenIncidents", "{n} open reports", { n: open })}
              </Link>
              <Link
                href={signInFirst(signedIn, `/cavalry/requests/new?section=${section}&kind=${kind}`)}
                className="font-medium text-[color:var(--color-text-muted)] hover:text-[color:var(--color-brand)]"
              >
                {rescue ? t("cavalry.section.askHere", "Ask for help") : t("cavalry.section.reportHere", "Report")}
              </Link>
              {l?.canBroadcast && (
                <Link
                  href={`/live/new?category=${encodeURIComponent(l.slug)}`}
                  className="font-medium text-[color:var(--color-text-muted)] hover:text-[color:var(--color-brand)]"
                >
                  {t("cavalry.section.goLiveHere", "Go live")}
                </Link>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** The rest of a section's kinds as small links, so nothing is unreachable. */
function OtherKinds({
  section,
  kinds,
  openByKind,
}: {
  section: CavalrySectionPage["section"];
  kinds: string[];
  openByKind: Record<string, number>;
}) {
  const t = useT();
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <span className={SECTION_LABEL}>{t("cavalry.section.alsoFor", "Also")}</span>
      {kinds.map((kind) => {
        const k = aidKindLabel(t, kind);
        return (
          <Link
            key={kind}
            href={`/cavalry/requests?section=${section}&kind=${kind}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[color:var(--color-border)] px-3 text-[12.5px] font-medium text-[color:var(--color-text-muted)] transition-colors hover:border-[color:var(--color-brand)] hover:text-[color:var(--color-brand)]"
          >
            <span aria-hidden>{k.emoji}</span>
            {k.label}
            <span className="tabular-nums text-[color:var(--color-text-subtle)]">{openByKind[kind] ?? 0}</span>
          </Link>
        );
      })}
    </div>
  );
}

/** The member's own part in this section, with links to their lists. */
function Activity({ page }: { page: CavalrySectionPage }) {
  const t = useT();
  const a = page.me.activity;
  if (!a) return null;
  const rescue = page.section === "RESCUE";
  const stats = [
    { n: a.posted, label: rescue ? t("cavalry.activity.posted", "Requests you posted") : t("cavalry.activity.reported", "Incidents you reported") },
    { n: a.helping, label: rescue ? t("cavalry.activity.helping", "Helping with now") : t("cavalry.activity.responding", "Responding to now") },
    { n: a.helped, label: rescue ? t("cavalry.activity.helped", "Helped to finish") : t("cavalry.activity.resolved", "Resolved with you") },
    { n: a.updates, label: t("cavalry.activity.updates", "Updates you shared") },
  ];
  return (
    <Block
      title={t("cavalry.activity.title", "Your activity")}
      blurb={t("cavalry.activity.blurb", "What you've posted, offered and shared here.")}
      action={
        <span className="flex flex-wrap gap-3">
          <SeeAll href="/cavalry/requests?section=mine" label={t("cavalry.activity.mine", "My posts")} />
          <SeeAll href="/cavalry/requests?section=volunteering" label={t("cavalry.activity.volunteering", "Where I'm helping")} />
        </span>
      }
    >
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className={`${CARD} p-4`}>
            <dd className="text-[26px] font-semibold leading-none tabular-nums tracking-[-0.02em]">{s.n}</dd>
            <dt className="mt-1.5 text-[12.5px] leading-snug text-[color:var(--color-text-muted)]">{s.label}</dt>
          </div>
        ))}
      </dl>
    </Block>
  );
}

/** A short list of rules, one line each. */
function Rules({ title, items, tone = "plain" }: { title: string; items: string[]; tone?: "plain" | "danger" }) {
  const t = useT();
  const danger = tone === "danger";
  return (
    <section
      className={
        danger
          ? "mb-8 rounded-2xl border border-[color:var(--color-danger-soft)] bg-[color:var(--color-danger-soft)] p-4 sm:p-5"
          : `${CARD} mb-9 p-5`
      }
    >
      <h2
        className={`text-[16px] font-semibold tracking-[-0.01em] ${danger ? "text-[color:var(--color-danger-ink)]" : ""}`}
      >
        {title}
      </h2>
      <ul
        className={`mt-2.5 space-y-1.5 text-[13.5px] leading-relaxed ${danger ? "text-[color:var(--color-danger-ink)]" : "text-[color:var(--color-text-muted)]"}`}
      >
        {items.map((i) => (
          <li key={i} className="flex gap-2">
            <span aria-hidden className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-70" />
            <span>{i}</span>
          </li>
        ))}
      </ul>
      <Link
        href="/cavalry/policy"
        className={`mt-3 inline-flex text-[13px] font-semibold hover:underline ${danger ? "text-[color:var(--color-danger-ink)]" : "text-[color:var(--color-brand)]"}`}
      >
        {t("cavalry.policy.read", "Read the full participation and safety policy")} <span aria-hidden>&nbsp;&rarr;</span>
      </Link>
    </section>
  );
}

/** "Go live" for the first category this member may broadcast in. */
function goLiveHref(page: CavalrySectionPage): string | null {
  const c = page.view.categories.find((x) => x.canBroadcast === true);
  return c ? `/live/new?category=${encodeURIComponent(c.slug)}` : null;
}

/**
 * What's live in the section, a row per category (the PDF's categories:
 * animal rescue, food distribution, accidents…), busiest first. Each row
 * is the Live page's own, with "See all" opening that category there.
 */
function CavalryLive({ page, reload }: { page: CavalrySectionPage; reload: () => void }) {
  const t = useT();
  const router = useRouter();
  const rows = page.liveRows;
  if (rows.length === 0) {
    return (
      <div className={`${CARD} px-5 py-7 text-center`}>
        <p className="text-[15px] font-medium">{t("cavalry.nobodyLive", "Nobody is live here right now")}</p>
        <p className="mx-auto mt-1 max-w-[50ch] text-[13.5px] text-[color:var(--color-text-muted)]">
          {page.section === "RESCUE"
            ? t(
                "cavalry.rescue.liveEmpty",
                "Broadcasts show up here the moment they start, sorted by what they're about: food runs, animal rescues, shelters and more.",
              )
            : t(
                "cavalry.resp.liveEmpty",
                "Broadcasts show up here the moment they start, sorted by what they're about: disasters, accidents, rescues and more.",
              )}
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-7">
      {rows.map((r) => (
        <LiveSectionRow
          key={r.category.id}
          section={{ categoryId: r.category.id, total: r.total, streams: r.streams }}
          category={r.category}
          onSeeAll={(slug) => router.push(`/live?category=${encodeURIComponent(slug)}`)}
          onChanged={reload}
        />
      ))}
    </div>
  );
}

/** The live block's line under its title: what's on, or who may go live. */
function liveBlurb(t: TFn, page: CavalrySectionPage, fallback: string): string {
  const live = page.liveRows.reduce((n, r) => n + r.total, 0);
  if (live === 0) return fallback;
  const watching = page.liveRows.reduce((n, r) => n + r.category.viewerCount, 0);
  return t("cavalry.section.liveSummary", "{live} live now, {watching} watching.", { live, watching });
}

/* ── Rescue ──────────────────────────────────────────────────── */

function RescueBody({ page, reload }: { page: CavalrySectionPage; reload: () => void }) {
  const t = useT();
  const { me } = page;
  const live = goLiveHref(page);
  const tiles = [
    {
      kind: "SHELTER",
      title: t("cavalry.rescue.focusHomelessTitle", "Homeless people"),
      blurb: t("cavalry.rescue.focusHomeless", "A bed for the night, a warm place, a way back."),
    },
    {
      kind: "FOOD",
      title: t("cavalry.rescue.focusFoodTitle", "Food distribution"),
      blurb: t("cavalry.rescue.focusFood", "Food runs, food banks and community feeding programmes."),
    },
    {
      kind: "ANIMAL",
      title: t("cavalry.rescue.focusAnimalsTitle", "Animals"),
      blurb: t("cavalry.rescue.focusAnimals", "Feeding and rescuing animals in distress."),
    },
    {
      kind: "COMMUNITY",
      title: t("cavalry.rescue.focusVulnerableTitle", "Vulnerable people and families"),
      blurb: t("cavalry.rescue.focusVulnerable", "Shopping, lifts, company and a hand for people who are struggling."),
    },
  ];

  return (
    <>
      <EmergencyBanner emergency={page.emergency} />

      <div className="mb-9 flex flex-wrap gap-2.5">
        <Link href={signInFirst(me.signedIn, "/cavalry/requests/new?section=RESCUE")} className={PRIMARY}>
          {t("cavalry.req.askForHelp", "Ask for help")}
        </Link>
        <Link href={signInFirst(me.signedIn, "/cavalry/requests/new?section=RESCUE&volunteers=1")} className={SECONDARY}>
          {t("cavalry.rescue.postVolunteer", "Post a volunteer opportunity")}
        </Link>
        {live && (
          <Link href={live} className={SECONDARY}>
            {t("cavalry.rescue.goLive", "Go live from a rescue")}
          </Link>
        )}
      </div>

      <Block
        title={t("cavalry.rescue.liveTitle", "Live from rescues")}
        blurb={liveBlurb(t, page, t("cavalry.rescue.liveBlurb", "Broadcasts of rescue and community support as they happen."))}
      >
        <CavalryLive page={page} reload={reload} />
      </Block>

      <Block
        title={t("cavalry.rescue.focusTitle", "What Rescue is for")}
        blurb={t("cavalry.rescue.focusBlurb", "Pick one to see who needs help, or to ask for it.")}
      >
        <KindTiles section="RESCUE" tiles={tiles} openByKind={page.openByKind} live={tileLive(page)} signedIn={me.signedIn} />
        <OtherKinds
          section="RESCUE"
          kinds={["CLOTHING", "MEDICAL", "TRANSPORT", "SUPPLIES", "ELDERLY", "OTHER"]}
          openByKind={page.openByKind}
        />
      </Block>

      <Block title={t("cavalry.hub.helpRequests", "Help requests")}>
        <SectionRequests section={page.view} />
      </Block>

      {page.local.country && (
        <Block
          title={t("cavalry.section.nearTitle", "In {country}", { country: page.local.country.name })}
          blurb={t("cavalry.rescue.nearBlurb", "Open requests where you are, most urgent first.")}
        >
          {page.local.items.length === 0 ? (
            <Empty text={t("cavalry.rescue.nearNone", "No open requests in your country right now.")} />
          ) : (
            <RequestGrid items={page.local.items} />
          )}
        </Block>
      )}

      <Block
        title={t("cavalry.rescue.volunteerTitle", "Volunteer opportunities")}
        blurb={t(
          "cavalry.rescue.volunteerBlurb",
          "Requests still short of helpers. Offer to help and the person who posted it will accept or decline.",
        )}
        action={
          <SeeAll
            href={signInFirst(me.signedIn, "/cavalry/requests/new?section=RESCUE&volunteers=1")}
            label={t("cavalry.rescue.postVolunteerShort", "Post one")}
          />
        }
      >
        {page.volunteering.length === 0 ? (
          <Empty text={t("cavalry.rescue.volunteerNone", "Nobody is asking for volunteers right now.")} />
        ) : (
          <RequestGrid items={page.volunteering} />
        )}
      </Block>

      <AidCompletedBlock section="RESCUE" completed={page.completed} />

      <Activity page={page} />

      <div className={`${CARD} mb-4 flex gap-3 p-4`}>
        <span aria-hidden className="text-[20px] leading-none">💛</span>
        <p className="text-[13.5px] leading-relaxed text-[color:var(--color-text-muted)]">
          <span className="font-semibold text-[color:var(--color-text)]">
            {t("cavalry.rescue.supportTitle", "Support verified work.")}
          </span>{" "}
          {t(
            "cavalry.rescue.supportBlurbRequests",
            "Donations in Rescue go only to verified first responders and rescue organisations: through the Donate button on their broadcasts, on their cards below, and on the requests they post. Never send money to anyone privately.",
          )}
        </p>
      </div>
      <Organizations organizations={page.organizations} responderCount={null} signedIn={page.me.signedIn} />

      <Rules
        title={t("cavalry.rescue.rulesTitle", "Helping safely")}
        items={[
          t("cavalry.rescue.rule1", "Your safety comes first. Don't go into unsafe buildings, water or traffic."),
          t("cavalry.rescue.rule2", "Ask before filming or photographing anyone, and never show children's faces or anyone's address."),
          t("cavalry.rescue.rule3", "Meet in public places and tell someone where you are going."),
          t("cavalry.rescue.rule4", "Approach injured or frightened animals with care, and call a vet or rescue group."),
          t("cavalry.rescue.rule5", "Give only to verified people and organisations. Report anything that looks wrong."),
        ]}
      />

      {!me.signedIn ? <SignInPrompt next="/cavalry/rescue" /> : !me.cavalryVerified ? <GetVerifiedCard /> : null}
    </>
  );
}

/* ── First Responders ────────────────────────────────────────── */

function RespondersBody({ page, reload }: { page: CavalrySectionPage; reload: () => void }) {
  const t = useT();
  const { me, emergency } = page;
  const live = goLiveHref(page);
  const number = emergency.fallback ? "112 / 911" : emergency.general;
  const tiles = [
    { kind: "NATURAL_DISASTER", blurb: t("cavalry.resp.kNatural", "Floods, storms, earthquakes and wildfires: where help is needed.") },
    { kind: "ACCIDENT", blurb: t("cavalry.resp.kAccident", "Road and other accidents, and help for those involved.") },
    { kind: "RESCUE_OPERATION", blurb: t("cavalry.resp.kRescue", "Search and rescue and other emergency operations.") },
    { kind: "ANIMAL_EMERGENCY", blurb: t("cavalry.resp.kAnimal", "Animals trapped, injured or in danger.") },
    { kind: "COMMUNITY_SAFETY", blurb: t("cavalry.resp.kSafety", "Hazards and risks to report before someone gets hurt.") },
    { kind: "CRIME", blurb: t("cavalry.resp.kCrime", "Document from a safe distance only. Never confront anyone.") },
    { kind: "CORRUPTION", blurb: t("cavalry.resp.kCorruption", "Corruption and public accountability, with facts you can show.") },
    {
      kind: "PUBLIC_UPDATE",
      title: t("cavalry.resp.kUpdateTitle", "Emergency awareness"),
      blurb: t("cavalry.resp.kUpdate", "Warnings and public updates people need to know."),
    },
  ];

  return (
    <>
      <Rules
        tone="danger"
        title={t("cavalry.resp.safetyTitle", "Safety first")}
        items={[
          t("cavalry.resp.safety1", "If anyone is hurt or in danger, call {number} before anything else.", { number }),
          t("cavalry.resp.safety2", "Never confront criminals, gangs or armed people. Move away and call the police."),
          t("cavalry.resp.safety3", "Film only from a safe place, and never get in the way of the emergency services."),
          t("cavalry.resp.safety4", "Don't show victims' or children's faces, or anyone's address."),
          t("cavalry.resp.safety5", "Restricted response activities are only for verified responders."),
        ]}
      />

      <div className="mb-9 flex flex-wrap gap-2.5">
        <Link href={signInFirst(me.signedIn, "/cavalry/requests/new?section=FIRST_RESPONDERS")} className={PRIMARY}>
          {t("cavalry.req.reportIncident", "Report an incident")}
        </Link>
        {live && (
          <Link href={live} className={SECONDARY}>
            {t("live.goLive", "Go live")}
          </Link>
        )}
        {!me.verified.includes("RESPONDER") && (
          <Link href={signInFirst(me.signedIn, "/settings/verification")} className={SECONDARY}>
            {t("cavalry.resp.becomeResponder", "Become a verified responder")}
          </Link>
        )}
      </div>

      <Block
        title={t("cavalry.resp.liveTitle", "Live from responders")}
        blurb={liveBlurb(t, page, t("cavalry.resp.liveBlurb", "Emergency activity updates and reporting from verified responders."))}
      >
        <CavalryLive page={page} reload={reload} />
      </Block>

      <Block
        title={t("cavalry.resp.kindsTitle", "What you can report")}
        blurb={t("cavalry.resp.kindsBlurb", "Anyone can report. Verified responders can respond and share updates.")}
      >
        <KindTiles section="FIRST_RESPONDERS" tiles={tiles} openByKind={page.openByKind} live={tileLive(page)} signedIn={me.signedIn} />
        <OtherKinds
          section="FIRST_RESPONDERS"
          kinds={["FIRE", "MEDICAL_EMERGENCY", "MISSING_PERSON", "OTHER"]}
          openByKind={page.openByKind}
        />
      </Block>

      {me.responder ? (
        <ResponderProfile responder={me.responder} onChanged={reload} />
      ) : (
        <BecomeResponder signedIn={me.signedIn} />
      )}

      <Block title={t("cavalry.hub.incidentReports", "Incident reports")}>
        <SectionRequests section={page.view} />
      </Block>

      {page.local.country && page.local.items.length > 0 && (
        <Block
          title={t("cavalry.section.nearTitle", "In {country}", { country: page.local.country.name })}
          blurb={t("cavalry.resp.nearBlurb", "Open incidents where you are, most urgent first.")}
        >
          <RequestGrid items={page.local.items} />
        </Block>
      )}

      <AidCompletedBlock section="FIRST_RESPONDERS" completed={page.completed} />

      <Activity page={page} />

      <Block
        title={t("cavalry.resp.listTitle", "Verified responders")}
        blurb={
          page.availableNow > 0
            ? t("cavalry.resp.listBlurbAvailable", "{count} verified, {available} available now.", {
                count: page.responderCount,
                available: page.availableNow,
              })
            : t("cavalry.resp.listBlurb", "{count} verified by the team: identity and qualifications checked.", {
                count: page.responderCount,
              })
        }
      >
        {page.responders.length === 0 ? (
          <Empty text={t("cavalry.resp.listNone", "No verified responders yet.")} />
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {page.responders.map((r) => (
              <ResponderCard key={r.userId} r={r} />
            ))}
          </ul>
        )}
      </Block>

      <Rules
        title={t("cavalry.resp.rulesTitle", "Who can do what")}
        items={[
          t("cavalry.resp.rule1", "Everyone: report incidents, ask for help, watch, comment and report a broadcast."),
          t("cavalry.resp.rule2", "Verified responders: go live here, respond to incidents, share emergency updates and join the Cavalry rooms."),
          t("cavalry.resp.rule3", "World We Care doesn't send anyone and isn't an emergency service. Responders act on their own training, within the law and their organisation's rules."),
          t("cavalry.resp.rule4", "Broadcasts and reports that put people in danger are removed straight away, and accounts can be suspended."),
        ]}
      />

      {!me.signedIn && <SignInPrompt next="/cavalry/responders" />}
    </>
  );
}

function trainingText(t: TFn, training: string[]): string {
  const opts = verificationLabels(t).options as Record<string, string>;
  return training.map((k) => opts[k] ?? k).join(", ");
}

function availabilityText(t: TFn, v: string | null): string | null {
  if (!v) return null;
  return (verificationLabels(t).options as Record<string, string>)[v] ?? null;
}

function Avatar({ name, url }: { name: string; url: string | null }) {
  return url ? (
    <Img src={url} alt="" variant="thumb" className="h-11 w-11 shrink-0 rounded-full object-cover" />
  ) : (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[color:var(--color-brand-soft)] text-[15px] font-semibold text-[color:var(--color-brand-ink)]">
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

function AvailableBadge() {
  const t = useT();
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--color-success-soft)] px-2 py-0.5 text-[11.5px] font-semibold text-[color:var(--color-success-ink)]">
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {t("cavalry.resp.availableNow", "Available now")}
    </span>
  );
}

function ResponderCard({ r }: { r: CavalryResponder }) {
  const t = useT();
  const facts = [
    r.yearsExperience !== null
      ? r.yearsExperience === 1
        ? t("cavalry.resp.oneYear", "1 year")
        : t("cavalry.resp.nYears", "{n} years", { n: r.yearsExperience })
      : null,
    r.organization,
    r.country ? `${r.country.emojiFlag ? `${r.country.emojiFlag} ` : ""}${r.country.name}` : null,
  ].filter((v): v is string => !!v);
  const usual = availabilityText(t, r.availability);
  return (
    <li className={`${CARD} flex items-start gap-3 p-4`}>
      <Avatar name={r.name} url={r.avatarUrl} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link
            href={`/u/${r.userId}`}
            className="text-[14.5px] font-semibold tracking-[-0.01em] hover:text-[color:var(--color-brand)]"
          >
            {r.name}
          </Link>
          {r.availableUntil && <AvailableBadge />}
        </div>
        {r.training.length > 0 && (
          <p className="mt-0.5 text-[12.5px] font-medium leading-snug">{trainingText(t, r.training)}</p>
        )}
        {facts.length > 0 && (
          <p className="mt-0.5 text-[12px] leading-snug text-[color:var(--color-text-muted)]">{facts.join(" · ")}</p>
        )}
        {usual && <p className="mt-0.5 text-[12px] text-[color:var(--color-text-subtle)]">{usual}</p>}
      </div>
    </li>
  );
}

/** A verified responder's own profile on this page, with the "Available now" switch. */
function ResponderProfile({
  responder: r,
  onChanged,
}: {
  responder: NonNullable<CavalrySectionPage["me"]["responder"]>;
  onChanged: () => void;
}) {
  const t = useT();
  const [until, setUntil] = useState<string | null>(r.availableUntil);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setUntil(r.availableUntil), [r.availableUntil]);

  const on = !!until && new Date(until).getTime() > Date.now();
  const flip = async () => {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/user/cavalry/availability", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ available: !on }),
    }).catch(() => null);
    const d = (await res?.json().catch(() => null)) as { availableUntil?: string | null; error?: string } | null;
    setBusy(false);
    if (!res?.ok) {
      setError(d?.error ?? t("cavalry.resp.switchFailed", "That didn't work. Try again."));
      return;
    }
    setUntil(d?.availableUntil ?? null);
    onChanged();
  };

  const usual = availabilityText(t, r.availability);
  const rows = [
    { k: t("cavalry.resp.training", "Training"), v: r.training.length ? trainingText(t, r.training) : null },
    {
      k: t("cavalry.resp.experience", "Experience"),
      v:
        r.yearsExperience === null
          ? null
          : r.yearsExperience === 1
            ? t("cavalry.resp.oneYear", "1 year")
            : t("cavalry.resp.nYears", "{n} years", { n: r.yearsExperience }),
    },
    { k: t("cavalry.resp.organisation", "Organisation"), v: r.organization },
    { k: t("cavalry.resp.usually", "Usually available"), v: usual },
    { k: t("cavalry.resp.skills", "Skills"), v: r.skills },
  ].filter((x): x is { k: string; v: string } => !!x.v);

  return (
    <Block
      title={t("cavalry.resp.profileTitle", "Your responder profile")}
      blurb={t("cavalry.resp.profileBlurb", "Verified by the team. Others see your name, training, experience, organisation and availability.")}
    >
      <div className={`${CARD} p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--color-border-soft)] pb-4">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar name={r.name} url={r.avatarUrl} />
            <div className="min-w-0">
              <p className="text-[15px] font-semibold">{r.name}</p>
              <p className="text-[12.5px] text-[color:var(--color-text-muted)]">
                {on
                  ? t("cavalry.resp.availableUntil", "Available now, until {time}", {
                      time: new Date(until!).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
                    })
                  : t("cavalry.resp.notAvailable", "Not marked as available")}
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            disabled={busy}
            onClick={() => void flip()}
            className={`inline-flex h-10 items-center gap-2.5 rounded-full border px-4 text-[13.5px] font-semibold transition-colors disabled:opacity-60 ${
              on
                ? "border-transparent bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)]"
                : "border-[color:var(--color-border)] hover:border-[color:var(--color-brand)]"
            }`}
          >
            <span
              aria-hidden
              className={`relative h-5 w-9 rounded-full transition-colors ${on ? "bg-[color:var(--color-success)]" : "bg-[color:var(--color-border)]"}`}
            >
              <span
                className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? "left-[18px]" : "left-0.5"}`}
              />
            </span>
            {t("cavalry.resp.availableNow", "Available now")}
          </button>
        </div>
        {error && <p className="mt-3 text-[12.5px] text-[color:var(--color-danger-ink)]">{error}</p>}
        <p className="mt-3 text-[12px] text-[color:var(--color-text-subtle)]">
          {t("cavalry.resp.switchHint", "Turns itself off after 12 hours, so nobody is shown as available by mistake.")}
        </p>
        {rows.length > 0 && (
          <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
            {rows.map((x) => (
              <div key={x.k} className="min-w-0">
                <dt className={SECTION_LABEL}>{x.k}</dt>
                <dd className="mt-0.5 whitespace-pre-line break-words text-[13.5px]">{x.v}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="mt-4 text-[12.5px] text-[color:var(--color-text-muted)]">
          {t("cavalry.resp.changeHint", "To change these, send an update under")}{" "}
          <Link href="/settings/verification" className="font-medium text-[color:var(--color-brand)] hover:underline">
            {t("cavalry.resp.settingsVerification", "Settings → Verification")}
          </Link>
          .
        </p>
      </div>
    </Block>
  );
}

/** How registration works, for a member who isn't a verified responder. */
function BecomeResponder({ signedIn }: { signedIn: boolean }) {
  const t = useT();
  const steps = [
    t("cavalry.resp.step1", "Apply with your training, years of experience, organisation, skills and when you're usually available."),
    t("cavalry.resp.step2", "Upload your ID and a qualification. They're seen only by the team."),
    t("cavalry.resp.step3", "The team checks who you are and what you're trained for. You must be 18 or over."),
    t("cavalry.resp.step4", "Once approved, you can go live here, respond to incidents, share updates and join the Cavalry rooms."),
  ];
  return (
    <Block
      title={t("cavalry.resp.becomeTitle", "Become a verified responder")}
      blurb={t(
        "cavalry.resp.becomeBlurb",
        "For paramedics, firefighters, nurses, search and rescue, veterans and other trained people.",
      )}
    >
      <div className={`${CARD} p-5`}>
        <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {steps.map((s, i) => (
            <li key={s} className="flex gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[color:var(--color-brand-soft)] text-[13px] font-semibold text-[color:var(--color-brand-ink)]">
                {i + 1}
              </span>
              <span className="text-[13.5px] leading-relaxed text-[color:var(--color-text-muted)]">{s}</span>
            </li>
          ))}
        </ol>
        <Link href={signInFirst(signedIn, "/settings/verification")} className={`${PRIMARY} mt-5`}>
          {t("cavalry.resp.apply", "Apply to be verified")}
        </Link>
      </div>
    </Block>
  );
}
