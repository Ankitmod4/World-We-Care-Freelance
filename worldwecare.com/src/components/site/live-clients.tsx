"use client";

/**
 * The two reader-facing surfaces for broadcasts: the list of what's
 * on, and one stream's watch page.
 *
 * Both are readable signed out. Anyone can stream and anyone can
 * watch — a live list behind a login would hide the platform from
 * exactly the person the plan describes as standing at the door.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CategoryTabs } from "./category-tabs";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Img } from "@/components/ui/img";
import { HlsPlayer } from "./hls-player";
import { LiveChat } from "./live-chat";
/**
 * Type-only, so nothing from the server lib — prisma included — is
 * pulled into this client bundle. It used to be a hand-copied mirror
 * of StreamCard living in this file, which is exactly how the two
 * drifted apart when `category` was added to one and not the other.
 */
import type { LiveSection, StreamCard, StreamCategory } from "@/lib/live-streams";
import { PageHeading } from "./page-heading";
import { useT } from "./locale-context";
import { serverText } from "@/lib/i18n-core";
import { TranslatedContent } from "./translated-content";
import { DonateButton } from "./donate-button";
import { ReportLink } from "./report-modal";
import { useToast } from "./confession-parts";
import {
  OwnSensitiveToggle,
  SensitiveBadge,
  SensitiveCheckbox,
  SensitiveSignInBox,
  SensitiveWarnOverlay,
} from "./sensitive-gate";

/**
 * The height the player and the chat share once they sit side by
 * side, so the two columns end together.
 *
 * The underscores are load-bearing: Tailwind turns them into spaces,
 * and `calc()` requires the spaces around its operator. Written as
 * `calc(100dvh-15rem)` it is invalid CSS, the whole declaration is
 * dropped, and the height silently never applies.
 */
const STAGE_H = "lg:h-[min(calc(100dvh_-_13rem),620px)]";

export interface LiveCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  emoji: string | null;
  color: string | null;
  liveCount: number;
  viewerCount: number;
  /** Set for the Cavalry categories (Rescue, First Responders). */
  section?: "RESCUE" | "FIRST_RESPONDERS" | null;
  broadcastRule?: BroadcastRule;
  /** Shown before going live and above the player. */
  safetyNotice?: string | null;
  donationsVerifiedOnly?: boolean;
  /** The go-live form starts with "Content warning" ticked. */
  sensitiveDefault?: boolean;
  /** Null signed out; false means this member may not go live here. */
  canBroadcast?: boolean | null;
}

export type BroadcastRule =
  | "ANYONE"
  | "VERIFIED"
  | "VERIFIED_RESPONDER"
  | "VERIFIED_RESPONDER_OR_ORGANIZATION"
  | "VERIFIED_ORGANIZATION"
  | "VERIFIED_TEACHER";

/**
 * Why a member can't go live in a category, in words. Each rule's
 * sentence is a literal t() call so the extractor can see it.
 */
export function broadcastRuleReason(t: ReturnType<typeof useT>, rule: BroadcastRule | undefined): string {
  switch (rule) {
    case "VERIFIED_RESPONDER":
      return t("live.cavalry.onlyResponders", "Only verified first responders can go live here");
    case "VERIFIED_RESPONDER_OR_ORGANIZATION":
      return t(
        "live.cavalry.onlyRespondersOrOrgs",
        "Only verified first responders and rescue organisations can go live here",
      );
    case "VERIFIED_ORGANIZATION":
      return t("live.cavalry.onlyOrgs", "Only verified rescue organisations can go live here");
    case "VERIFIED_TEACHER":
      return t("live.cavalry.onlyTeachers", "Only verified teachers can go live here");
    default:
      return t("live.cavalry.onlyVerified", "Only verified members can go live here");
  }
}

/**
 * Donations on a stream are refused unless its owner is a verified
 * responder or organisation. A team broadcast (no owner) is the charity's
 * own and always takes them, as on the server.
 */
export function donationsBlocked(stream: Pick<StreamCard, "category" | "ownerVerified" | "ownerUserId">): boolean {
  return (
    !!stream.category?.donationsVerifiedOnly &&
    !!stream.ownerUserId &&
    !stream.ownerVerified.some((k) => k === "RESPONDER" || k === "ORGANIZATION")
  );
}

/**
 * "Verified first responder" / "Verified organisation" next to an
 * owner's name. Nothing for anyone else: a teacher's verification says
 * nothing about an emergency broadcast.
 */
export function VerifiedBadge({
  kinds,
  compact = false,
  short = false,
}: {
  kinds: StreamCard["ownerVerified"];
  compact?: boolean;
  /** Just "Verified" (the full wording on hover): for a card's narrow name line. */
  short?: boolean;
}) {
  const t = useT();
  const label = kinds.includes("RESPONDER")
    ? t("live.cavalry.verifiedResponder", "Verified first responder")
    : kinds.includes("ORGANIZATION")
      ? t("live.cavalry.verifiedOrg", "Verified organisation")
      : null;
  if (!label) return null;
  return (
    <span
      title={label}
      aria-label={label}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-[color:var(--color-success-soft)] font-medium text-[color:var(--color-success-ink)] ${
        compact ? "px-1.5 py-0.5 text-[10.5px]" : "px-2 py-0.5 text-[11.5px]"
      }`}
    >
      <svg width="12" height="12" viewBox="0 0 20 20" fill="none" aria-hidden>
        <path
          d="M10 2.5l6 2.2v4.6c0 3.9-2.6 6.9-6 8.2-3.4-1.3-6-4.3-6-8.2V4.7l6-2.2z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path d="M7.3 10l1.9 1.9 3.6-3.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span aria-hidden={short || undefined}>{short ? t("live.cavalry.verifiedShort", "Verified") : label}</span>
    </span>
  );
}

/** The admin's safety notice for a category, in the site's warning box. */
export function SafetyNotice({ text, className = "" }: { text: string; className?: string }) {
  const t = useT();
  return (
    <div
      role="note"
      className={`rounded-[12px] border border-[color:var(--color-warning-soft)] bg-[color:var(--color-warning-soft)] px-3.5 py-2.5 text-[13px] leading-relaxed text-[color:var(--color-warning-ink)] ${className}`}
    >
      <span className="font-semibold">{t("live.cavalry.safetyTitle", "Safety first")}: </span>
      <span className="whitespace-pre-wrap">{text}</span>
    </div>
  );
}

/**
 * The category badge on a card.
 *
 * The admin's colour tints the chip rather than filling it: a
 * saturated fill at this size fights the LIVE badge for attention,
 * and an admin picking a pale colour would leave unreadable text.
 */
function CategoryBadge({ category }: { category: LiveCategory | StreamCategory }) {
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1 truncate rounded-full px-2 py-0.5 text-[11px] font-medium ${
        category.color
          ? ""
          : "bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-muted)]"
      }`}
      style={
        category.color
          ? { backgroundColor: `${category.color}1f`, color: category.color }
          : undefined
      }
    >
      {category.emoji && <span aria-hidden>{category.emoji}</span>}
      <span className="truncate">
        <TranslatedContent kind="liveCategory" id={category.id} field="name" text={category.name} toggle={false} />
      </span>
    </span>
  );
}

/**
 * One tile in the category rail.
 *
 * Says what its numbers count. "Check-ins 3" reads as an index; "3 live
 * · 47 watching" answers the question someone actually has. A category
 * with nothing on drops to a muted "Nobody live" rather than showing a
 * 0, because a zero still looks like a statistic worth reading.
 */
/**
 * One tile in the category directory.
 *
 * A link, not a filter: clicking opens that category's own page. The
 * numbers say what they count — "Check-ins 3" reads as an index, while
 * "3 live · 47 watching" answers the question someone actually has. A
 * category with nothing on says so in words rather than showing a 0,
 * because a zero still looks like a statistic worth reading.
 */
/**
 * A live category's tile.
 *
 * The shared tile with one addition: the red dot. It is the
 * at-a-glance signal on this page — you are scanning for anything
 * that is on RIGHT NOW, and a number reads slower than a colour.
 * A quiet category still gets a tile, because "nobody live in
 * Recovery at 4am" is information.
 */

/* ── the category directory ──────────────────────────────────── */

/**
 * /live — pick a category, then pick a broadcast.
 *
 * Seeded with counts rendered on the server so the numbers are right
 * on first paint, then refreshed on a timer: someone leaves this page
 * open and a broadcast starting should change the tile under them.
 */
export function LiveCategories({
  initial,
  initialCategory = null,
  signedIn,
  blockedReason,
}: {
  initial: LiveCategory[];
  /** From `?category=` (category links redirect here with it). */
  initialCategory?: string | null;
  signedIn: boolean;
  blockedReason: string | null;
}) {
  const t = useT();
  const router = useRouter();
  const [categories, setCategories] = useState<LiveCategory[]>(initial);
  const [active, setActiveState] = useState<string | null>(
    initialCategory && initial.some((c) => c.slug === initialCategory) ? initialCategory : null,
  );
  // Keep the address in step, so a category can be shared and Back works.
  const setActive = (slug: string | null) => {
    setActiveState(slug);
    router.replace(slug ? `/live?category=${encodeURIComponent(slug)}` : "/live", { scroll: false });
  };
  const [streams, setStreams] = useState<StreamCard[] | null>(null);
  // "Everything": a row per category instead of one mixed grid.
  const [sections, setSections] = useState<LiveSection[] | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/user/live/categories", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const d = (await res.json()) as { categories?: LiveCategory[] };
    if (d.categories) setCategories(d.categories);
  }, []);

  /**
   * The broadcasts themselves, on the index.
   *
   * NO LOAD MORE HERE, and that is not an oversight. Every other
   * section pages because its list only grows; this one holds what is
   * on AIR RIGHT NOW, which is a handful at best and often none. A
   * button offering to fetch more of something there is no more of
   * would be furniture pretending to be a control.
   *
   * It refreshes on the same 30-second timer as the counts, because a
   * list of live broadcasts that is a minute stale is wrong rather
   * than merely old.
   */
  const loadStreams = useCallback(async () => {
    const qs = active ? `?category=${encodeURIComponent(active)}` : "?view=sections";
    const res = await fetch(`/api/user/live${qs}`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) {
      if (active) setStreams([]);
      else setSections([]);
      return;
    }
    const d = (await res.json()) as { streams?: StreamCard[]; sections?: LiveSection[] };
    if (active) setStreams(d.streams ?? []);
    else setSections(d.sections ?? []);
  }, [active]);

  useEffect(() => {
    setStreams(null);
    setSections(null);
    void loadStreams();
  }, [loadStreams]);

  const seeAll = (slug: string) => {
    setActive(slug);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  useEffect(() => {
    const timer = setInterval(() => {
      void load();
      void loadStreams();
    }, 30_000);
    return () => clearInterval(timer);
  }, [load, loadStreams]);

  const totalLive = categories.reduce((n, c) => n + c.liveCount, 0);

  const nobodyLive = (
    <div className="rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] p-10 text-center shadow-card">
      <p className="text-[15px] font-medium">
        {active
          ? t("live.noneHere", "Nobody is live in here")
          : t("live.noneNow", "Nobody is live right now")}
      </p>
      <p className="mx-auto mt-1 max-w-[46ch] text-[13.5px] text-[color:var(--color-text-muted)]">
        {signedIn && !blockedReason
          ? t(
              "live.beFirst",
              "You could be the first. A quiet stream with two people watching is still two people who turned up.",
            )
          : t("live.tryAnother", "Try another category, or check back shortly.")}
      </p>
    </div>
  );

  return (
    <>
      {/*
        `note` carries the live count, which used to be half the
        sentence under the title. It changes every 30 seconds, so it
        can't live in editable copy — but it's the most useful thing on
        the page and it stays.
      */}
      <PageHeading
        title={t("page.liveTitle", "Live")}
        intro={t("page.liveIntro", "Pick a category to see what's on — or start something yourself.")}
        note={
          totalLive === 0
            ? t("live.nobodyBroadcasting", "Nobody is broadcasting at the moment.")
            : totalLive === 1
              ? t("live.oneBroadcast", "1 broadcast on right now.")
              : t("live.nBroadcasts", "{n} broadcasts on right now.", { n: totalLive })
        }
        actions={
          signedIn ? (
            <div className="flex shrink-0 items-center gap-2">
              <Link
                href="/live/mine"
                className="inline-flex h-10 shrink-0 items-center rounded-full border border-[color:var(--color-border)] px-4 text-[13.5px] font-medium text-[color:var(--color-text-muted)] transition-colors hover:border-[color:var(--color-brand)] hover:text-[color:var(--color-brand)]"
              >
                {t("live.myStreams", "My streams")}
              </Link>
            {blockedReason ? (
              <span className="inline-flex h-10 shrink-0 cursor-not-allowed items-center rounded-full bg-[color:var(--color-surface-muted)] px-4 text-[13.5px] font-semibold text-[color:var(--color-text-subtle)]">
                {t("live.goLive", "Go live")}
              </span>
            ) : (
              <Link
                href="/live/new"
                className="inline-flex h-10 shrink-0 items-center rounded-full bg-[color:var(--color-brand)] px-4 text-[13.5px] font-semibold text-[color:var(--color-on-brand)] transition-colors hover:bg-[color:var(--color-brand-hover)]"
              >
                {t("live.goLive", "Go live")}
              </Link>
            )}
            </div>
          ) : null
        }
      />

      {signedIn && blockedReason && (
        <p className="mb-5 rounded-[12px] border border-[color:var(--color-warning-soft)] bg-[color:var(--color-warning-soft)] px-3.5 py-2.5 text-[13px] leading-relaxed text-[color:var(--color-warning-ink)]">
          {blockedReason}
        </p>
      )}

      {/* A member blocked by their own broadcast needs to reach it even
          when it is unlisted and therefore in no category listing —
          which is exactly the case when something has gone wrong and
          they are trying to get unstuck. */}
      {signedIn && blockedReason && <MyOpenStreams onChanged={() => void load()} />}

      {categories.length === 0 ? (
        <div className="rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] p-10 text-center shadow-card">
          <p className="text-[15px] font-medium">{t("live.noCategories", "No categories yet")}</p>
          <p className="mx-auto mt-1 max-w-[46ch] text-[13.5px] text-[color:var(--color-text-muted)]">
            {t("live.noCategoriesBlurb", "An admin needs to set these up before anyone can go live.")}
          </p>
        </div>
      ) : (
        <>
          <CategoryTabs
            kind="liveCategory"
            categories={categories.map((c) => ({
              id: c.id,
              name: c.name,
              slug: c.slug,
              emoji: c.emoji,
              count: c.liveCount,
            }))}
            value={active}
            onChange={setActive}
            allLabel={t("events.everything", "Everything")}
            label={t("live.categories", "Live categories")}
          />

          {!active ? (
            sections === null ? (
              <SectionsSkeleton />
            ) : sections.length === 0 ? (
              nobodyLive
            ) : (
              <div className="space-y-9">
                {sections.map((sec) => (
                  <LiveSectionRow
                    key={sec.categoryId ?? "other"}
                    section={sec}
                    category={categories.find((c) => c.id === sec.categoryId)}
                    onSeeAll={seeAll}
                    onChanged={() => void loadStreams()}
                  />
                ))}
              </div>
            )
          ) : streams === null ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="aspect-video animate-pulse rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface-muted)]"
                />
              ))}
            </div>
          ) : streams.length === 0 ? (
            nobodyLive
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {streams.map((st) => (
                <LiveCard
                  key={st.id}
                  stream={st}
                  onChanged={() => void loadStreams()}
                  showCategory={false}
                />
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}

/* ── a row per category ──────────────────────────────────────── */

const CARET_LEFT =
  "M165.66,202.34a8,8,0,0,1-11.32,11.32l-80-80a8,8,0,0,1,0-11.32l80-80a8,8,0,0,1,11.32,11.32L91.31,128Z";
const CARET_RIGHT =
  "M181.66,133.66l-80,80a8,8,0,0,1-11.32-11.32L164.69,128,90.34,53.66a8,8,0,0,1,11.32-11.32l80,80A8,8,0,0,1,181.66,133.66Z";

function PadlockIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 20 20" fill="none" aria-hidden className="shrink-0">
      <rect x="4.5" y="9" width="11" height="8" rx="1.8" stroke="currentColor" strokeWidth="1.6" />
      <path d="M7 9V6.8a3 3 0 016 0V9" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function Caret({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 256 256" className="h-4 w-4" fill="currentColor" aria-hidden>
      <path d={d} />
    </svg>
  );
}

/**
 * One category's busiest broadcasts on "Everything", as a sideways
 * row. A row, not a grid: with ten categories live a grid per
 * category is ten walls, and the row's clipped last card is what says
 * there is more to the side. "See all" opens the category's tab.
 */
export function LiveSectionRow({
  section,
  category,
  onSeeAll,
  onChanged,
}: {
  section: LiveSection;
  /** Undefined for the last row: no category, or one switched off. */
  category?: LiveCategory;
  onSeeAll: (slug: string) => void;
  onChanged: () => void;
}) {
  const t = useT();
  const strip = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ prev: false, next: false });

  // Arrows only when the row actually overflows, and each one only
  // while there is somewhere left to go.
  const measure = useCallback(() => {
    const el = strip.current;
    if (!el) return;
    setEdges({
      prev: el.scrollLeft > 4,
      next: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
    });
  }, []);
  useEffect(() => {
    measure();
    const el = strip.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, section.streams.length]);

  const page = (dir: 1 | -1) => {
    const el = strip.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: "smooth" });
  };

  const more = section.total > section.streams.length;
  const arrow =
    "inline-flex h-8 w-8 items-center justify-center rounded-full border border-[color:var(--color-border)] text-[color:var(--color-text-muted)] transition-colors hover:border-[color:var(--color-brand)] hover:text-[color:var(--color-brand)] disabled:pointer-events-none disabled:opacity-35";

  return (
    <section aria-labelledby={`live-row-${section.categoryId ?? "other"}`}>
      <div className="mb-3 flex items-center gap-3">
        <h2
          id={`live-row-${section.categoryId ?? "other"}`}
          className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5"
        >
          <span className="flex min-w-0 items-center gap-2 text-[17px] font-semibold tracking-[-0.01em]">
            <span
              aria-hidden
              className="h-2.5 w-2.5 shrink-0 rounded-full bg-[color:var(--color-brand)]"
              style={category?.color ? { backgroundColor: category.color } : undefined}
            />
            {category ? (
              <TranslatedContent kind="liveCategory" id={category.id} field="name" text={category.name} toggle={false} />
            ) : (
              t("live.otherStreams", "More live now")
            )}
          </span>
          <span className="text-[13px] font-normal tabular-nums text-[color:var(--color-text-muted)]">
            {t("live.nLive", "{n} live", { n: section.total })}
          </span>
        </h2>
        {(edges.prev || edges.next) && (
          <div className="hidden shrink-0 gap-1.5 sm:flex">
            <button type="button" className={arrow} disabled={!edges.prev} onClick={() => page(-1)} aria-label={t("live.scrollBack", "Show earlier")}>
              <Caret d={CARET_LEFT} />
            </button>
            <button type="button" className={arrow} disabled={!edges.next} onClick={() => page(1)} aria-label={t("live.scrollOn", "Show more")}>
              <Caret d={CARET_RIGHT} />
            </button>
          </div>
        )}
        {category && (
          <button
            type="button"
            onClick={() => onSeeAll(category.slug)}
            className="shrink-0 text-[13px] font-semibold text-[color:var(--color-brand)] hover:underline"
          >
            {t("live.seeAll", "See all")}
          </button>
        )}
      </div>

      {/* Bleeds to the phone's edge, like the home page's rows, so a
          clipped card says "there is more this way". */}
      <div
        ref={strip}
        onScroll={measure}
        className="-mx-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <ul className="flex snap-x snap-mandatory gap-4">
          {section.streams.map((st) => (
            <li key={st.id} className="grid w-[82%] max-w-[320px] shrink-0 snap-start sm:w-[300px]">
              <LiveCard stream={st} onChanged={onChanged} showCategory={!category} />
            </li>
          ))}
          {more && category && (
            <li className="grid w-[46%] max-w-[200px] shrink-0 snap-start sm:w-[180px]">
              <button
                type="button"
                onClick={() => onSeeAll(category.slug)}
                className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[color:var(--color-border)] p-4 text-center text-[13.5px] font-semibold text-[color:var(--color-brand)] transition-colors hover:border-[color:var(--color-brand)]"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[color:var(--color-brand-soft)]">
                  <Caret d={CARET_RIGHT} />
                </span>
                {t("live.seeAllN", "See all {n}", { n: section.total })}
              </button>
            </li>
          )}
        </ul>
      </div>
    </section>
  );
}

/** Two rows' worth of shapes while "Everything" loads. */
function SectionsSkeleton() {
  return (
    <div className="space-y-9" aria-hidden>
      {[0, 1].map((r) => (
        <div key={r}>
          <div className="mb-3 h-5 w-40 animate-pulse rounded-full bg-[color:var(--color-surface-muted)]" />
          <div className="-mx-4 flex gap-4 overflow-hidden px-4 sm:mx-0 sm:px-0">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="aspect-video w-[82%] max-w-[320px] shrink-0 animate-pulse rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface-muted)] sm:w-[300px]"
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── one category's broadcasts ───────────────────────────────── */

/**
 * /live/category/[slug] — what's on in one category.
 *
 * Seeded from the server and polled, same as the directory. The back
 * link is always to the directory rather than history, so arriving
 * from a shared link still has somewhere to go.
 */
export function LiveInCategory({
  category,
  initial,
  signedIn,
  blockedReason,
}: {
  category: LiveCategory;
  initial: StreamCard[];
  signedIn: boolean;
  blockedReason: string | null;
}) {
  const t = useT();
  const [streams, setStreams] = useState<StreamCard[]>(initial);

  const load = useCallback(async () => {
    const res = await fetch(
      `/api/user/live?category=${encodeURIComponent(category.slug)}`,
      { cache: "no-store" },
    ).catch(() => null);
    if (!res?.ok) return;
    const d = (await res.json()) as { streams?: StreamCard[] };
    if (d.streams) setStreams(d.streams);
  }, [category.slug]);

  useEffect(() => {
    const timer = setInterval(load, 30_000);
    return () => clearInterval(timer);
  }, [load]);

  return (
    <>
      <Link
        href="/live"
        className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-[color:var(--color-text-muted)] transition-colors hover:text-[color:var(--color-brand)]"
      >
        <span aria-hidden>&larr;</span> {t("live.allCategories", "All categories")}
      </Link>

      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[20px]"
            style={{
              backgroundColor: category.color
                ? `${category.color}1f`
                : "var(--color-surface-muted)",
            }}
            aria-hidden
          >
            {category.emoji ?? "\u2022"}
          </span>
          <div className="min-w-0">
            <h1 className="text-[22px] font-semibold tracking-[-0.02em]">
              <TranslatedContent kind="liveCategory" id={category.id} field="name" text={category.name} toggle={false} />
            </h1>
            <p className="mt-0.5 max-w-[62ch] text-[13.5px] text-[color:var(--color-text-muted)]">
              {category.description ??
                (streams.length === 0
                  ? t("live.nothingHere", "Nothing on in here at the moment.")
                  : streams.length === 1
                    ? t("live.oneBroadcast", "1 broadcast on right now.")
                    : t("live.nBroadcasts", "{n} broadcasts on right now.", {
                        n: streams.length,
                      }))}
            </p>
          </div>
        </div>
        {signedIn && !blockedReason && (
          <Link
            href="/live/new"
            className="inline-flex h-10 shrink-0 items-center rounded-full bg-[color:var(--color-brand)] px-4 text-[13.5px] font-semibold text-[color:var(--color-on-brand)] transition-colors hover:bg-[color:var(--color-brand-hover)]"
          >
            {t("live.goLive", "Go live")}
          </Link>
        )}
      </header>

      {streams.length === 0 ? (
        <div className="rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] p-10 text-center shadow-card">
          <p className="text-[15px] font-medium">
            {t("live.noneIn", "Nobody is live in {name}", { name: category.name })}
          </p>
          <p className="mx-auto mt-1 max-w-[46ch] text-[13.5px] text-[color:var(--color-text-muted)]">
            {signedIn && !blockedReason
              ? t(
                  "live.beFirst",
                  "You could be the first. A quiet stream with two people watching is still two people who turned up.",
                )
              : t("live.tryAnother", "Try another category, or check back shortly.")}
          </p>
          <Link
            href="/live"
            className="mt-3 inline-flex h-9 items-center rounded-full border border-[color:var(--color-border)] px-4 text-[13px] font-medium text-[color:var(--color-text-muted)] transition-colors hover:border-[color:var(--color-brand)] hover:text-[color:var(--color-brand)]"
          >
            {t("live.seeEveryCategory", "See every category")}
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {streams.map((s) => (
            <LiveCard
              key={s.id}
              stream={s}
              onChanged={() => void load()}
              showCategory={false}
            />
          ))}
        </div>
      )}
    </>
  );
}

function MyOpenStreams({ onChanged }: { onChanged: () => void }) {
  const t = useT();
  const [mine, setMine] = useState<StreamCard[] | null>(null);

  useEffect(() => {
    let alive = true;
    void fetch("/api/user/live/mine", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { streams: [] }))
      .then((d: { streams?: StreamCard[] }) => {
        if (alive) setMine((d.streams ?? []).filter((s) => s.status !== "ENDED"));
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);

  if (!mine || mine.length === 0) return null;

  return (
    <section className="mb-6">
      <h2 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-subtle)]">
        {t("campaigns.yours", "Yours")}
      </h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {mine.map((s) => (
          <LiveCard key={s.id} stream={s} onChanged={onChanged} />
        ))}
      </div>
    </section>
  );
}

export function LiveCard({
  stream,
  onChanged,
  showCategory = true,
}: {
  stream: StreamCard;
  onChanged?: () => void;
  /** Off inside a category page, where every card would repeat the
   *  same badge and say nothing. */
  showCategory?: boolean;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);

  const end = async () => {
    if (
      !window.confirm(
        t("live.endConfirm", 'End "{title}"? Anyone watching is disconnected.', {
          title: stream.title,
        }),
      )
    )
      return;
    setBusy(true);
    await fetch(`/api/user/live/${stream.slug}/end`, { method: "POST" }).catch(() => undefined);
    setBusy(false);
    onChanged?.();
  };

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] shadow-card transition-shadow hover:shadow-elevated">
      <Link
        href={`/live/${stream.slug}`}
        className="relative block aspect-video w-full bg-gradient-to-br from-[color:var(--color-brand-soft)] to-[color:var(--color-surface-muted)]"
      >
        {/* The badge tells the truth about the row it is on. The
            browse list only holds live streams, but the owner's own
            list also shows one that was set up and never started —
            and a LIVE badge on that is the lie that sent someone
            looking for a broadcast that does not exist. */}
        {stream.status === "LIVE" ? (
          <>
            <span className="absolute left-2 top-2 inline-flex items-center gap-1.5 rounded-full bg-[color:var(--color-danger)] px-2 py-0.5 text-[11px] font-semibold text-[color:var(--color-on-danger)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--color-surface)]" aria-hidden />
              {t("live.badgeLive", "LIVE")}
            </span>
            <span className="absolute bottom-2 right-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-white">
              {t("live.nWatching", "{n} watching", { n: stream.viewerCount })}
            </span>
          </>
        ) : (
          <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white">
            {stream.status === "IDLE"
              ? t("live.notStarted", "Not started")
              : t("live.ended", "Ended")}
          </span>
        )}
        {stream.visibility === "UNLISTED" && (
          <span className="absolute right-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white">
            {t("live.unlisted", "Unlisted")}
          </span>
        )}
        {stream.sensitive && <SensitiveBadge className="absolute bottom-2 left-2" />}
      </Link>

      <div className="flex flex-1 flex-col gap-1 p-3">
        <Link
          href={`/live/${stream.slug}`}
          className="text-[14.5px] font-semibold leading-snug tracking-[-0.01em] line-clamp-2 hover:text-[color:var(--color-brand)]"
        >
          <TranslatedContent kind="liveStream" id={stream.id} field="title" text={stream.title} toggle={false} />
        </Link>
        {showCategory && stream.category && (
          <div className="mt-1 flex">
            <CategoryBadge category={stream.category} />
          </div>
        )}

        <p className="mt-auto flex items-center gap-2 pt-1.5 text-[12.5px] text-[color:var(--color-text-muted)]">
          <Avatar name={stream.ownerName} url={stream.ownerAvatar} />
          <span className="min-w-0 truncate">{stream.ownerName}</span>
          <VerifiedBadge kinds={stream.ownerVerified} compact short />
        </p>

        {/* Your own stream, with the two things you'd want from a card
            you are looking at because something went wrong. */}
        {stream.isMine && (
          <div className="mt-2 flex gap-1.5 border-t border-[color:var(--color-border-soft)] pt-2">
            <Link
              href={`/live/${stream.slug}/broadcast`}
              className="inline-flex h-8 items-center rounded-full border border-[color:var(--color-border)] px-3 text-[12.5px] font-medium text-[color:var(--color-text-muted)] transition-colors hover:border-[color:var(--color-brand)] hover:text-[color:var(--color-brand)]"
            >
              {t("live.controls", "Controls")}
            </Link>
            <button
              type="button"
              disabled={busy}
              onClick={() => void end()}
              className="inline-flex h-8 items-center rounded-full border border-[color:var(--color-border)] px-3 text-[12.5px] font-medium text-[color:var(--color-text-muted)] transition-colors hover:border-[color:var(--color-danger)] hover:text-[color:var(--color-danger)] disabled:opacity-50"
            >
              {busy ? t("live.ending", "Ending…") : t("live.end", "End")}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

/* ── watching one ────────────────────────────────────────────── */

export function LiveWatch({
  slug,
  initial,
  signedIn = false,
}: {
  slug: string;
  initial: StreamCard;
  /** Chat is readable signed out; posting is not. */
  signedIn?: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [stream, setStream] = useState(initial);
  const [watchUrl, setWatchUrl] = useState<string | null>(null);
  const [viewers, setViewers] = useState(initial.viewerCount);
  // Content warning: the player waits behind "View" (nothing loads until then).
  const [revealed, setRevealed] = useState(false);
  const [toast, notify] = useToast();

  const load = useCallback(async () => {
    const res = await fetch(`/api/user/live/${slug}`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const d = (await res.json()) as { stream: StreamCard; watchUrl: string | null };
    setStream(d.stream);
    setWatchUrl(d.watchUrl);
  }, [slug]);

  useEffect(() => { void load(); }, [load]);

  // Poll while it's live: the count, and whether it has ended.
  useEffect(() => {
    if (stream.status === "ENDED") return;
    const timer = setInterval(() => {
      void fetch(`/api/user/live/${slug}/viewers`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { viewers?: number; live?: boolean } | null) => {
          if (typeof d?.viewers === "number") setViewers(d.viewers);
          // Ended elsewhere — reload so the page stops pretending.
          if (d && d.live === false && stream.status === "LIVE") void load();
        })
        .catch(() => undefined);
    }, 10_000);
    return () => clearInterval(timer);
  }, [slug, stream.status, load]);

  const noDonations = donationsBlocked(stream);

  return (
    <>
      {/* The category's safety notice (the Cavalry ones carry one), read
          before the video rather than after it. */}
      {stream.category?.safetyNotice && <SafetyNotice text={stream.category.safetyNotice} className="mb-4" />}

      {/*
       * Video and chat side by side from `lg` up, stacked below it.
       *
       * The chat is a COLUMN next to the video rather than a panel
       * under it, because on a wide screen a chat below the fold is a
       * chat nobody reads — and the video is capped in height anyway,
       * so the space beside it was already going spare.
       */}
      <div className="mb-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div
          className={`overflow-hidden rounded-[14px] bg-[#0b0f10] shadow-card aspect-video lg:aspect-auto ${STAGE_H}`}
        >
          {stream.contentGate === "SIGN_IN" ? (
            // Signed out: the server sends no watch URL, so no player at all.
            <div className="flex h-full w-full items-center justify-center p-4">
              <SensitiveSignInBox next={`/live/${slug}`} className="w-full max-w-md" />
            </div>
          ) : stream.contentGate === "WARN" && !revealed ? (
            <div className="relative h-full w-full">
              <SensitiveWarnOverlay onView={() => setRevealed(true)} />
            </div>
          ) : (
            <HlsPlayer
              src={stream.status === "LIVE" ? watchUrl : null}
              className="h-full w-full"
            />
          )}
        </div>

        <div className={STAGE_H}>
          <LiveChat slug={slug} status={stream.status} signedIn={signedIn} />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] shadow-card">
        <div className="p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-[20px] font-semibold leading-snug tracking-[-0.02em] sm:text-[23px]">
                <TranslatedContent kind="liveStream" id={stream.id} field="title" text={stream.title} toggle={false} />
              </h1>
              <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] text-[color:var(--color-text-muted)]">
                <Avatar name={stream.ownerName} url={stream.ownerAvatar} />
                {stream.ownerUserId ? (
                  <Link href={`/u/${stream.ownerUserId}`} className="font-medium hover:underline">
                    {stream.ownerName}
                  </Link>
                ) : (
                  <span className="font-medium">{stream.ownerName}</span>
                )}
                <VerifiedBadge kinds={stream.ownerVerified} />
                {stream.status === "LIVE" && (
                  <>
                    <span aria-hidden>·</span>
                    <span className="tabular-nums">{t("live.nWatching", "{n} watching", { n: viewers })}</span>
                  </>
                )}
                {stream.recording && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[color:var(--color-danger)]/10 px-2 py-0.5 text-[11.5px] font-semibold text-[color:var(--color-danger)]">
                    {t("live.recording", "Recording")}
                  </span>
                )}
                {stream.sensitive && <SensitiveBadge />}
              </p>
            </div>

            {stream.status === "LIVE" ? (
              <div className="flex shrink-0 items-center gap-2">
                {/*
                  ONLY WHILE SOMEBODY IS ACTUALLY ON AIR.

                  `IDLE` is a broadcaster still setting up and `ENDED`
                  is over; in both cases the tip jar would be out with
                  nobody behind it. That is the same rule the event
                  page follows for a cancelled or finished event, and
                  the server applies it again on the way through — the
                  status here can be minutes old, since it is refreshed
                  by a poll, so the button being visible is never what
                  decides whether a donation is allowed.

                  The broadcast decides its own recipient server-side,
                  from `liveStreamId`. Handing the page a
                  `recipientUserId` would have been fewer moving parts
                  and worse: the donation would land with no cause on
                  it, indistinguishable in the ledger from any other
                  payment to that person.

                  Hides itself when Stripe is not connected.
                */}
                {/* A Cavalry category can restrict donations to verified
                    responders and organisations. The server refuses the
                    rest anyway; hiding the button says so up front. */}
                {!noDonations && (
                  <DonateButton
                    liveStreamId={stream.id}
                    causeLabel={stream.title}
                    signedIn={signedIn}
                  />
                )}
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[color:var(--color-danger)] px-3 py-1.5 text-[12.5px] font-semibold text-[color:var(--color-on-danger)]">
                  <span className="h-2 w-2 rounded-full bg-[color:var(--color-surface)]" aria-hidden />
                  {t("nav.live", "Live")}
                </span>
              </div>
            ) : (
              <span className="shrink-0 rounded-full bg-[color:var(--color-surface-muted)] px-3 py-1.5 text-[12.5px] font-medium text-[color:var(--color-text-muted)]">
                {stream.status === "ENDED"
                  ? t("live.ended", "Ended")
                  : t("live.notStarted", "Not started")}
              </span>
            )}
          </div>

          {stream.status === "LIVE" && noDonations && (
            <p className="mt-2 text-[12.5px] text-[color:var(--color-text-subtle)]">
              {t(
                "live.cavalry.donationsVerifiedOnly",
                "Donations here go only to verified first responders and rescue organisations.",
              )}
            </p>
          )}

          {stream.summary && (
            <p className="mt-3 max-w-[70ch] whitespace-pre-wrap text-[14px] leading-relaxed">
              <TranslatedContent kind="liveStream" id={stream.id} field="summary" text={stream.summary} toggle={false} />
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            {stream.category && (
              <Link href={`/live?category=${encodeURIComponent(stream.category.slug)}`} className="inline-flex">
                <CategoryBadge category={stream.category} />
              </Link>
            )}
            <ShareButton title={stream.title} />
            {signedIn && !stream.isMine && (
              <ReportLink
                what="stream"
                endpoint="/api/user/reports"
                extra={{ kind: "LIVE_STREAM", id: stream.id }}
                author={stream.ownerName}
                text={stream.title}
                className="inline-flex min-h-9 items-center text-[12.5px] text-[color:var(--color-text-subtle)] hover:text-[color:var(--color-danger)]"
              />
            )}
          </div>

          {stream.isMine && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {stream.status !== "ENDED" && (
                <Button size="sm" onClick={() => router.push(`/live/${slug}/broadcast`)}>
                  {t("live.openControls", "Open the broadcast controls")}
                </Button>
              )}
              <OwnSensitiveToggle
                kind="stream"
                id={stream.id}
                sensitive={stream.sensitive}
                locked={stream.sensitiveLocked}
                buttonClassName="inline-flex h-9 items-center rounded-full border border-[color:var(--color-border)] px-3.5 text-[13px] font-medium text-[color:var(--color-text-muted)] transition-colors hover:border-[color:var(--color-brand)] hover:text-[color:var(--color-brand)] disabled:opacity-50"
                onChanged={(r) => {
                  setStream((s) => ({ ...s, sensitive: r.sensitive, sensitiveLocked: r.sensitiveLocked }));
                  notify(
                    r.sensitive
                      ? t("content.sensitive.added", "Content warning added.")
                      : t("content.sensitive.removed", "Content warning removed."),
                  );
                }}
                onError={notify}
              />
            </div>
          )}
        </div>
      </div>

      {stream.status === "ENDED" && signedIn && <Recordings slug={slug} />}

      {toast}

      <p className="text-[12px] text-[color:var(--color-text-subtle)]">
        {t(
          "live.privacyNote",
          "Live video is carried by our streaming server, so it is encrypted while it travels but not end-to-end encrypted. Anything you broadcast {visibility}.",
          {
            visibility:
              stream.visibility === "PUBLIC"
                ? t("live.isPublic", "is public")
                : t("live.isUnlisted", "can be seen by anyone with the link"),
          },
        )}
      </p>
    </>
  );
}

/** Share sheet where the browser has one, otherwise copy the link. */
function ShareButton({ title }: { title: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = window.location.href.split("?")[0]!;
    if (navigator.share) {
      await navigator.share({ title, url }).catch(() => undefined);
      return;
    }
    await navigator.clipboard?.writeText(url).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };
  return (
    <button
      type="button"
      onClick={() => void share()}
      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[color:var(--color-border)] px-3.5 text-[13px] font-medium text-[color:var(--color-text-muted)] transition-colors hover:border-[color:var(--color-brand)] hover:text-[color:var(--color-brand)]"
    >
      {copied ? t("live.linkCopied", "Link copied") : t("live.share", "Share")}
    </button>
  );
}

interface RecordingPart {
  start: string;
  durationSec: number;
  url: string;
}

/**
 * The recording of an ended broadcast, when one was kept. Signed-in only:
 * the links are signed per member (see listStreamRecordings).
 */
function Recordings({ slug }: { slug: string }) {
  const t = useT();
  const [data, setData] = useState<{ available: boolean; reason: string | null; recordings: RecordingPart[] } | null>(null);

  useEffect(() => {
    let alive = true;
    void fetch(`/api/user/live/${slug}/recordings`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive) setData(d); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [slug]);

  // Nothing was recorded: say nothing, the "Ended" badge already explains the empty player.
  if (!data || !data.recordings.length) return null;
  const minutes = (s: number) => Math.max(1, Math.round(s / 60));
  return (
    <section className="mt-4 overflow-hidden rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] p-4 shadow-card sm:p-5">
      <h2 className="text-[15px] font-semibold">{t("live.recordingTitle", "Watch the recording")}</h2>
      <div className="mt-3 space-y-4">
        {data.recordings.map((r, i) => (
          <div key={r.start}>
            {data.recordings.length > 1 && (
              <p className="mb-1.5 text-[12.5px] text-[color:var(--color-text-muted)]">
                {t("live.recordingPart", "Part {n} · {minutes} min", { n: i + 1, minutes: minutes(r.durationSec) })}
              </p>
            )}
            <video controls preload="metadata" playsInline src={r.url} className="aspect-video w-full rounded-[12px] bg-black" />
          </div>
        ))}
      </div>
    </section>
  );
}

/* ── your own broadcasts ─────────────────────────────────────── */

/** /live/mine — every stream you've set up, newest first, past ones included. */
export function MyStreams() {
  const t = useT();
  const [mine, setMine] = useState<StreamCard[] | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/user/live/mine", { cache: "no-store" }).catch(() => null);
    const d = res?.ok ? ((await res.json()) as { streams?: StreamCard[] }) : null;
    setMine(d?.streams ?? []);
  }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <>
      <PageHeading
        title={t("live.myStreams", "My streams")}
        intro={t("live.myStreamsIntro", "Everything you've broadcast, and anything still set up. Ended streams keep their chat and any recording.")}
        actions={
          <Link
            href="/live/new"
            className="inline-flex h-10 shrink-0 items-center rounded-full bg-[color:var(--color-brand)] px-4 text-[13.5px] font-semibold text-[color:var(--color-on-brand)] transition-colors hover:bg-[color:var(--color-brand-hover)]"
          >
            {t("live.goLive", "Go live")}
          </Link>
        }
      />
      {mine === null ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="aspect-video animate-pulse rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface-muted)]" />
          ))}
        </div>
      ) : mine.length === 0 ? (
        <div className="rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] p-10 text-center shadow-card">
          <p className="text-[15px] font-medium">{t("live.noStreamsYet", "You haven't gone live yet")}</p>
          <p className="mx-auto mt-1 max-w-[46ch] text-[13.5px] text-[color:var(--color-text-muted)]">
            {t("live.noStreamsYetBlurb", "When you do, your broadcasts show up here.")}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {mine.map((s) => (
            <LiveCard key={s.id} stream={s} onChanged={() => void load()} />
          ))}
        </div>
      )}
    </>
  );
}

function Avatar({ name, url }: { name: string; url: string | null }) {
  if (url) {
    return (
      <Img src={url} alt="" variant="thumb" className="h-6 w-6 shrink-0 rounded-full object-cover" />
    );
  }
  return (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[color:var(--color-brand-soft)] text-[10.5px] font-semibold text-[color:var(--color-brand-ink)]">
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

/* ── creating one ────────────────────────────────────────────── */

export function NewStream({
  defaultVisibility,
  initialCategory = null,
}: {
  defaultVisibility: "PUBLIC" | "UNLISTED";
  /** A category slug from `?category=` (the Cavalry hub links here with one). */
  initialCategory?: string | null;
}) {
  const t = useT();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [visibility, setVisibility] = useState(defaultVisibility);
  const [categories, setCategories] = useState<LiveCategory[] | null>(null);
  const [categoryId, setCategoryId] = useState("");
  const [sensitive, setSensitive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void fetch("/api/user/live/categories", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { categories: [] }))
      .then((d: { categories?: LiveCategory[] }) => {
        if (!alive) return;
        const list = d.categories ?? [];
        setCategories(list);
        // Preselect the category the link asked for, unless this member
        // may not broadcast there.
        const wanted = initialCategory ? list.find((c) => c.slug === initialCategory) : undefined;
        if (wanted && wanted.canBroadcast !== false) setCategoryId(wanted.id);
      })
      .catch(() => { if (alive) setCategories([]); });
    return () => { alive = false; };
  }, [initialCategory]);

  const selected = categories?.find((c) => c.id === categoryId) ?? null;

  // Grouped: everyday categories, then Rescue and First Responders, each
  // with its own heading (they hold a dozen of the PDF's categories). The
  // section the link came from goes first. A section the member can't use
  // at all shows one line saying why, not a row of padlocks.
  const linked = categories?.find((c) => c.slug === initialCategory)?.section ?? null;
  const groups = (["", "RESCUE", "FIRST_RESPONDERS"] as const)
    .map((key) => {
      const cats = (categories ?? []).filter((c) => (c.section ?? "") === key);
      return { key, cats, closed: key !== "" && cats.length > 0 && cats.every((c) => c.canBroadcast === false) };
    })
    .filter((g) => g.cats.length > 0)
    .sort((a, b) => (b.key === linked ? 1 : 0) - (a.key === linked ? 1 : 0));
  const grouped = groups.length > 1;
  const groupTitle = (key: "" | "RESCUE" | "FIRST_RESPONDERS") =>
    key === "RESCUE"
      ? t("live.group.rescue", "Rescue")
      : key === "FIRST_RESPONDERS"
        ? t("live.group.firstResponders", "First Responders")
        : t("live.group.everyday", "Everyday");
  // The padlocked ones that still show as chips, explained underneath.
  const locked = groups.filter((g) => !g.closed).flatMap((g) => g.cats.filter((c) => c.canBroadcast === false));

  const chip = (c: LiveCategory) => {
    const on = categoryId === c.id;
    const off = c.canBroadcast === false;
    return (
      <button
        key={c.id}
        type="button"
        aria-pressed={on}
        disabled={off}
        title={off ? broadcastRuleReason(t, c.broadcastRule) : undefined}
        onClick={() => setCategoryId(on ? "" : c.id)}
        className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors ${
          off
            ? "cursor-not-allowed border border-dashed border-[color:var(--color-border)] text-[color:var(--color-text-subtle)] opacity-70"
            : on
              ? "bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)]"
              : "border border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:border-[color:var(--color-brand)] hover:text-[color:var(--color-text)]"
        }`}
      >
        {c.emoji && <span aria-hidden>{c.emoji}</span>}
        <TranslatedContent kind="liveCategory" id={c.id} field="name" text={c.name} toggle={false} />
        {off && <PadlockIcon />}
      </button>
    );
  };

  // The content warning starts as the chosen category says (First
  // Responders starts ticked), and follows it when the category changes.
  const sensitiveDefault = !!selected?.sensitiveDefault;
  useEffect(() => {
    setSensitive(sensitiveDefault);
  }, [categoryId, sensitiveDefault]);

  const create = async () => {
    // Belt and braces — the button is disabled without one, but a
    // stream with no category is unbrowsable and the server refuses it
    // anyway, so say so here rather than round-tripping for the error.
    if (!categoryId) {
      setError(t("live.pickCategory", "Choose a category so people can find your stream."));
      return;
    }
    setBusy(true);
    setError(null);
    const res = await fetch("/api/user/live", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, summary, visibility, categoryId, sensitive }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const d = (await res?.json().catch(() => ({}))) as { error?: string; code?: string } | undefined;
      // Going live in Cavalry needs its policy accepted once.
      if (res?.status === 428 && d?.code === "CAVALRY_POLICY") {
        const cat = categories?.find((c) => c.id === categoryId);
        window.location.assign(`/cavalry/policy?next=${encodeURIComponent(`/live/new${cat ? `?category=${encodeURIComponent(cat.slug)}` : ""}`)}`);
        return;
      }
      setError(serverText(t, d?.error) || t("live.createFailed", "Couldn't create that stream."));
      return;
    }
    const d = (await res.json()) as { stream: StreamCard };
    // Straight to the preview — creating a stream and going live are
    // one intention, and a list page in between helps nobody.
    router.push(`/live/${d.stream.slug}/broadcast`);
  };

  return (
    <div className="mx-auto max-w-xl">
      <header className="mb-5">
        <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{t("live.goLive", "Go live")}</h1>
        <p className="mt-0.5 text-[13.5px] text-[color:var(--color-text-muted)]">
          {t("live.previewFirst", "You\u2019ll see a preview before anything is broadcast.")}
        </p>
      </header>

      <div className="space-y-4 rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] p-5 shadow-card">
        <label className="block">
          <span className="mb-1 block text-[12px] font-medium text-[color:var(--color-text-muted)]">
            {t("live.whatIsIt", "What is it?")}
          </span>
          <input
            value={title}
            maxLength={200}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("live.titlePlaceholder", "Morning walk and a chat")}
            className="h-11 w-full rounded-[12px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 text-[14px] focus:border-[color:var(--color-brand)] focus:outline-none focus:ring-4 focus:ring-[color:var(--color-brand-soft)]"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[12px] font-medium text-[color:var(--color-text-muted)]">
            {t("common.anythingElseOptional", "Anything else \u2014 optional")}
          </span>
          <textarea
            value={summary}
            rows={3}
            maxLength={400}
            onChange={(e) => setSummary(e.target.value)}
            className="w-full resize-none rounded-[12px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-2 text-[14px] leading-relaxed focus:border-[color:var(--color-brand)] focus:outline-none focus:ring-4 focus:ring-[color:var(--color-brand-soft)]"
          />
        </label>

        <fieldset>
          <legend className="mb-1.5 text-[12px] font-medium text-[color:var(--color-text-muted)]">
            {t("live.category", "Category")}
          </legend>
          {categories === null ? (
            <p className="text-[13px] text-[color:var(--color-text-subtle)]">
              {t("common.loading", "Loading\u2026")}
            </p>
          ) : categories.length === 0 ? (
            // Required, and none exist: that is an admin gap, not
            // something the member can fix. Say which, so they don't
            // sit re-clicking a dead button.
            <p className="rounded-[12px] border border-[color:var(--color-warning-soft)] bg-[color:var(--color-warning-soft)] px-3.5 py-2.5 text-[13px] leading-relaxed text-[color:var(--color-warning-ink)]">
              {t(
                "live.noCategoriesSetUp",
                "No categories have been set up yet, so streams can\u2019t be created. Let an admin know.",
              )}
            </p>
          ) : (
            <>
              <div className="space-y-3">
                {groups.map((g) => (
                  <div key={g.key || "everyday"}>
                    {grouped && (
                      <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-subtle)]">
                        {groupTitle(g.key)}
                      </p>
                    )}
                    {g.closed ? (
                      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-[12px] border border-dashed border-[color:var(--color-border)] px-3 py-2 text-[12.5px] text-[color:var(--color-text-muted)]">
                        <PadlockIcon />
                        {broadcastRuleReason(t, g.cats[0].broadcastRule)}
                        <Link
                          href="/settings/verification"
                          className="font-medium text-[color:var(--color-brand)] hover:underline"
                        >
                          {t("live.cavalry.getVerified", "Get verified")}
                        </Link>
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">{g.cats.map(chip)}</div>
                    )}
                  </div>
                ))}
              </div>
              <p className="mt-1.5 text-[12px] text-[color:var(--color-text-subtle)]">
                {selected?.description ??
                  t(
                    "live.categoryHint",
                    "Pick the one closest to what you'll be doing — it's how people find you on the Live page.",
                  )}
              </p>
              {/* Greyed-out categories say why, and where to fix it. */}
              {locked.length > 0 && (
                <div className="mt-2 rounded-[12px] bg-[color:var(--color-surface-muted)] px-3 py-2 text-[12px] leading-relaxed text-[color:var(--color-text-muted)]">
                  <ul className="space-y-0.5">
                    {locked.map((c) => (
                      <li key={c.id}>
                        <span className="font-medium text-[color:var(--color-text)]">
                          {c.emoji && <span aria-hidden>{c.emoji} </span>}
                          <TranslatedContent kind="liveCategory" id={c.id} field="name" text={c.name} toggle={false} />
                        </span>
                        {": "}
                        {broadcastRuleReason(t, c.broadcastRule)}
                      </li>
                    ))}
                  </ul>
                  <Link
                    href="/settings/verification"
                    className="mt-1 inline-flex font-medium text-[color:var(--color-brand)] hover:underline"
                  >
                    {t("live.cavalry.getVerified", "Get verified")} <span aria-hidden>&nbsp;&rarr;</span>
                  </Link>
                </div>
              )}
            </>
          )}
        </fieldset>

        <fieldset>
          <legend className="mb-1.5 text-[12px] font-medium text-[color:var(--color-text-muted)]">
            {t("live.whoCanWatch", "Who can watch")}
          </legend>
          <div className="space-y-2">
            <Choice
              checked={visibility === "PUBLIC"}
              onSelect={() => setVisibility("PUBLIC")}
              label={t("live.anyone", "Anyone")}
              hint={t("live.anyoneHint", "Listed on the Live page while you're broadcasting.")}
            />
            <Choice
              checked={visibility === "UNLISTED"}
              onSelect={() => setVisibility("UNLISTED")}
              label={t("live.linkOnly", "Only people I send the link to")}
              hint={t("live.linkOnlyHint", "Not listed anywhere. The link is unguessable, but anyone who has it can watch — treat it as shareable, not private.")}
            />
          </div>
        </fieldset>

        <SensitiveCheckbox checked={sensitive} onChange={setSensitive} disabled={busy} />

        {selected?.safetyNotice && <SafetyNotice text={selected.safetyNotice} />}

        {error && <p className="text-[12.5px] text-[color:var(--color-danger)]">{error}</p>}

        <div className="flex justify-end">
          <Button
            loading={busy}
            disabled={!title.trim() || !categoryId}
            onClick={() => void create()}
          >
            {t("live.setUpCamera", "Set up the camera")}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Choice({
  checked,
  onSelect,
  label,
  hint,
}: {
  checked: boolean;
  onSelect: () => void;
  label: string;
  hint: string;
}) {
  return (
    <label
      className={`flex cursor-pointer gap-3 rounded-[12px] border p-3 transition-colors ${
        checked
          ? "border-[color:var(--color-brand)] bg-[color:var(--color-brand-soft)]/40"
          : "border-[color:var(--color-border)] hover:border-[color:var(--color-brand)]"
      }`}
    >
      <input
        type="radio"
        name="visibility"
        checked={checked}
        onChange={onSelect}
        className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--color-brand)]"
      />
      <span className="min-w-0">
        <span className="block text-[13.5px] font-medium">{label}</span>
        <span className="mt-0.5 block text-[12px] leading-relaxed text-[color:var(--color-text-subtle)]">
          {hint}
        </span>
      </span>
    </label>
  );
}
