/**
 * Cavalry: the Rescue and First Responders hub (requirement module 3,
 * docs/features/cavalry.md).
 *
 * The hub is a view over things that exist elsewhere:
 *   - live categories with a `section` (Rescue, First Responders), and
 *     what is on air in them;
 *   - CAVALRY-tier chat rooms;
 *   - approved verifications: the organisation directory and the
 *     responder count;
 *   - the emergency number for the viewer's country.
 *
 * Readable signed out, like /live: someone looking for help should not
 * meet a login wall first.
 */

import type { Prisma } from "@prisma/client";
import type { CavalrySection, VerificationKind } from "@prisma/client";
import { prisma } from "./db";
import { listPublicCategories, type PublicLiveCategory } from "./live-categories";
import { listLive, type StreamCard } from "./live-streams";
import { emergencyNumbersFor, type EmergencyNumbers } from "./emergency-numbers";
import { isCavalryVerified } from "./broadcast-rules";
import { verifiedKinds } from "./verifications";
import { ACTIVE_STATUSES, aidActivity, aidOpenByKind, aidSummary, listAidRequests, type AidRequestCard } from "./aid-requests";
import { getHiddenIds } from "./blocks";
import { aidCompletedStats, type AidCompletedStats } from "./aid-stats";

export interface CavalrySectionView {
  section: CavalrySection;
  categories: PublicLiveCategory[];
  /** Public broadcasts on air in this section's categories. */
  live: StreamCard[];
  /** Help requests (Rescue) or incidents (First Responders) still open, and the most urgent few. */
  requests: { open: number; recent: AidRequestCard[] };
}

export interface CavalryOrganization {
  userId: string;
  /** The organisation's name from its verification, else the member's name. */
  name: string;
  orgType: string | null;
  website: string | null;
  avatarUrl: string | null;
  country: { name: string; code: string; emojiFlag: string | null } | null;
  verifiedAt: string | null;
}

export interface CavalryRoom {
  slug: string;
  name: string;
  description: string | null;
  emoji: string | null;
  color: string | null;
  memberCount: number;
}

export interface CavalryHub {
  sections: CavalrySectionView[];
  emergency: EmergencyNumbers & { fallback: boolean; alternate: string | null };
  organizations: CavalryOrganization[];
  responderCount: number;
  rooms: CavalryRoom[];
  me: {
    signedIn: boolean;
    verified: VerificationKind[];
    /** Verified responder or organisation: may join Cavalry rooms. */
    cavalryVerified: boolean;
  };
}

const ORG_LIMIT = 60;
const LIVE_PER_SECTION = 12;

function str(v: unknown, max: number): string | null {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
}

/** Only http(s) links are shown; anything else is dropped. */
function safeUrl(v: unknown): string | null {
  const s = str(v, 300);
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export async function listCavalryOrganizations(opts: { countryId?: string | null; take?: number } = {}) {
  const rows = await prisma.verificationApplication.findMany({
    where: {
      kind: "ORGANIZATION",
      status: "APPROVED",
      user: { isActive: true, bannedAt: null },
      ...(opts.countryId ? { countryId: opts.countryId } : {}),
    },
    orderBy: { decidedAt: "desc" },
    take: Math.min(200, Math.max(1, opts.take ?? ORG_LIMIT)),
    select: {
      userId: true,
      details: true,
      countryId: true,
      decidedAt: true,
      user: { select: { displayName: true, avatarUrl: true } },
    },
  });
  const countryIds = [...new Set(rows.map((r) => r.countryId).filter((v): v is string => !!v))];
  const countries = countryIds.length
    ? await prisma.country.findMany({
        where: { id: { in: countryIds } },
        select: { id: true, name: true, code: true, emojiFlag: true },
      })
    : [];
  const byId = new Map(countries.map((c) => [c.id, c]));

  return rows.map((r): CavalryOrganization => {
    const d = (r.details && typeof r.details === "object" ? r.details : {}) as Record<string, unknown>;
    const c = r.countryId ? byId.get(r.countryId) : undefined;
    return {
      userId: r.userId,
      name: str(d.orgName, 160) ?? r.user.displayName,
      orgType: str(d.orgType, 40),
      website: safeUrl(d.website),
      avatarUrl: r.user.avatarUrl,
      country: c ? { name: c.name, code: c.code, emojiFlag: c.emojiFlag } : null,
      verifiedAt: r.decidedAt?.toISOString() ?? null,
    };
  });
}

/** The viewer's country code: their profile, else a ?country= hint. */
async function viewerCountryCode(viewerId: string | null, hint: string | null): Promise<string | null> {
  if (viewerId) {
    const u = await prisma.user.findUnique({
      where: { id: viewerId },
      select: { countryId: true },
    });
    if (u?.countryId) {
      const c = await prisma.country.findUnique({ where: { id: u.countryId }, select: { code: true } });
      if (c?.code) return c.code;
    }
  }
  const h = (hint ?? "").trim().toUpperCase();
  return /^[A-Z]{2}$/.test(h) ? h : null;
}

export async function getCavalryHub(opts: {
  viewerId: string | null;
  /** ISO2 from the client (e.g. the device locale) when signed out. */
  countryHint?: string | null;
}): Promise<CavalryHub> {
  const kinds = opts.viewerId ? await verifiedKinds(opts.viewerId) : [];
  const viewerKinds = opts.viewerId ? kinds : null;

  const blocked = opts.viewerId ? await getHiddenIds(opts.viewerId) : [];
  const [cats, code, organizations, responderCount, rooms, requests] = await Promise.all([
    listPublicCategories(viewerKinds),
    viewerCountryCode(opts.viewerId, opts.countryHint ?? null),
    listCavalryOrganizations(),
    prisma.verificationApplication.count({
      where: { kind: "RESPONDER", status: "APPROVED", user: { isActive: true, bannedAt: null } },
    }),
    prisma.chatRoom.findMany({
      where: { tier: "CAVALRY", status: "ACTIVE" },
      orderBy: [{ isFeatured: "desc" }, { sortOrder: "asc" }, { name: "asc" }],
      take: 30,
      select: { slug: true, name: true, description: true, emoji: true, color: true, memberCount: true },
    }),
    aidSummary(opts.viewerId, blocked),
  ]);

  const sections: CavalrySectionView[] = [];
  for (const section of ["RESCUE", "FIRST_RESPONDERS"] as const) {
    const categories = cats.filter((c) => c.section === section);
    const live = (
      await Promise.all(
        categories
          .filter((c) => c.liveCount > 0)
          .map((c) => listLive({ viewerId: opts.viewerId, categoryId: c.id, take: LIVE_PER_SECTION })),
      )
    )
      .flat()
      .sort((a, b) => b.viewerCount - a.viewerCount)
      .slice(0, LIVE_PER_SECTION);
    sections.push({ section, categories, live, requests: requests[section] });
  }

  return {
    sections,
    emergency: emergencyNumbersFor(code),
    organizations,
    responderCount,
    rooms,
    me: {
      signedIn: !!opts.viewerId,
      verified: kinds,
      cavalryVerified: isCavalryVerified(kinds),
    },
  };
}

/* ── the Rescue and First Responders pages ─────────────────────── */

/** "Available now" lasts this long, then turns itself off. */
export const RESPONDER_AVAILABLE_HOURS = 12;

/** A verified first responder, as the First Responders page shows them. */
export interface CavalryResponder {
  userId: string;
  name: string;
  avatarUrl: string | null;
  /** From their verification: PARAMEDIC, FIREFIGHTER, … */
  training: string[];
  yearsExperience: number | null;
  organization: string | null;
  /** What they said when applying: ON_CALL, WEEKENDS, OCCASIONAL. */
  availability: string | null;
  /** The "Available now" switch, while it lasts. */
  availableUntil: string | null;
  country: { name: string; code: string; emojiFlag: string | null } | null;
}

/** The viewer's own responder profile, with what only they see. */
export interface CavalryResponderSelf extends CavalryResponder {
  skills: string | null;
}

function strList(v: unknown, max: number): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()).map((x) => x.trim().slice(0, 40)).slice(0, max) : [];
}

function numOrNull(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
}

/**
 * Verified first responders: display name, training, years, organisation
 * and availability. ID documents, legal names and skills are never part
 * of this. Available-now first, then the most recently verified.
 */
/** Active, not banned, and not on a timed suspension. */
const LISTABLE_RESPONDER = (): Prisma.UserWhereInput => ({
  isActive: true,
  bannedAt: null,
  OR: [{ suspendedUntil: null }, { suspendedUntil: { lt: new Date() } }],
});

/** How many verified responders are available right now (all of them, not just those listed). */
export async function countAvailableResponders(): Promise<number> {
  return prisma.verificationApplication.count({
    where: { kind: "RESPONDER", status: "APPROVED", user: { ...LISTABLE_RESPONDER(), responderAvailableUntil: { gt: new Date() } } },
  });
}

export async function listCavalryResponders(opts: { take?: number; userId?: string } = {}): Promise<CavalryResponderSelf[]> {
  const rows = await prisma.verificationApplication.findMany({
    where: {
      kind: "RESPONDER",
      status: "APPROVED",
      user: LISTABLE_RESPONDER(),
      ...(opts.userId ? { userId: opts.userId } : {}),
    },
    // Available ones first in the query itself: sorting after `take`
    // dropped anyone available who was verified earlier than the newest 60.
    orderBy: [{ user: { responderAvailableUntil: { sort: "desc", nulls: "last" } } }, { decidedAt: "desc" }],
    take: Math.min(200, Math.max(1, opts.take ?? 60)),
    select: {
      userId: true,
      details: true,
      countryId: true,
      user: { select: { displayName: true, avatarUrl: true, responderAvailableUntil: true } },
    },
  });
  // One approved application per member is the rule, but never list
  // anybody twice if history says otherwise.
  const seen = new Set<string>();
  const unique = rows.filter((r) => !seen.has(r.userId) && !!seen.add(r.userId));
  const countryIds = [...new Set(unique.map((r) => r.countryId).filter((v): v is string => !!v))];
  const countries = countryIds.length
    ? await prisma.country.findMany({ where: { id: { in: countryIds } }, select: { id: true, name: true, code: true, emojiFlag: true } })
    : [];
  const byId = new Map(countries.map((c) => [c.id, c]));
  const now = Date.now();

  const list = unique.map((r): CavalryResponderSelf => {
    const d = (r.details && typeof r.details === "object" ? r.details : {}) as Record<string, unknown>;
    const c = r.countryId ? byId.get(r.countryId) : undefined;
    const until = r.user.responderAvailableUntil;
    return {
      userId: r.userId,
      name: r.user.displayName,
      avatarUrl: r.user.avatarUrl,
      training: strList(d.training, 13),
      yearsExperience: numOrNull(d.yearsExperience),
      organization: str(d.organization, 160),
      availability: str(d.availability, 20),
      availableUntil: until && until.getTime() > now ? until.toISOString() : null,
      country: c ? { name: c.name, code: c.code, emojiFlag: c.emojiFlag } : null,
      skills: str(d.skills, 1500),
    };
  });
  return list.sort((a, b) => Number(!!b.availableUntil) - Number(!!a.availableUntil));
}

/** Switch "Available now" on (for 12 hours) or off. Verified responders only. */
export async function setResponderAvailable(userId: string, available: boolean): Promise<string | null> {
  const kinds = await verifiedKinds(userId);
  if (!kinds.includes("RESPONDER")) throw new Error("NOT_RESPONDER");
  const until = available ? new Date(Date.now() + RESPONDER_AVAILABLE_HOURS * 3600_000) : null;
  await prisma.user.update({ where: { id: userId }, data: { responderAvailableUntil: until } });
  return until?.toISOString() ?? null;
}

/**
 * The PDF's own categories (migration 20261231000001_cavalry_live_types),
 * by live category slug, with the request kind whose tile they belong to.
 * A category renamed by an admin keeps its slug, so it stays matched; one
 * not listed here (the section's main category, or one an admin adds)
 * still gets its own row on the page, just no tile.
 */
export const CAVALRY_LIVE_KINDS: Record<CavalrySection, Record<string, string>> = {
  RESCUE: {
    "homeless-help": "SHELTER",
    "food-distribution": "FOOD",
    "animal-rescue": "ANIMAL",
    "vulnerable-families": "COMMUNITY",
  },
  FIRST_RESPONDERS: {
    "natural-disasters": "NATURAL_DISASTER",
    accidents: "ACCIDENT",
    "emergency-rescue": "RESCUE_OPERATION",
    "animal-emergencies": "ANIMAL_EMERGENCY",
    "community-safety": "COMMUNITY_SAFETY",
    "street-crime": "CRIME",
    corruption: "CORRUPTION",
    "emergency-awareness": "PUBLIC_UPDATE",
  },
};

/** Broadcasts per row on a section page; "See all" opens the category on /live. */
const LIVE_PER_ROW = 10;

/** One live category on a section page, with what's on in it now. */
export interface CavalryLiveRow {
  category: PublicLiveCategory;
  /** The request kind whose tile this category belongs to, if any. */
  kind: string | null;
  /** Live in it for this viewer; can be more than `streams`. */
  total: number;
  /** The busiest few, busiest first. */
  streams: StreamCard[];
}

export interface CavalrySectionPage {
  section: CavalrySection;
  view: CavalrySectionView;
  /** A row per category with someone live, busiest category first. */
  liveRows: CavalryLiveRow[];
  /** Per tile kind: its live category and how many are on air in it. */
  liveByKind: Record<string, { slug: string; liveCount: number }>;
  emergency: CavalryHub["emergency"];
  /** Open requests or incidents per kind, for the tiles. */
  openByKind: Record<string, number>;
  /** Open ones in the viewer's country (location-based), most urgent first. */
  local: { country: { name: string; code: string } | null; items: AidRequestCard[] };
  /** Rescue: open requests still short of volunteers. */
  volunteering: AidRequestCard[];
  /** Completed (resolved) activities, kept apart from the ones closed without being resolved. */
  completed: { stats: AidCompletedStats; recent: AidRequestCard[] };
  /** Rescue: verified organisations. First Responders: none. */
  organizations: CavalryOrganization[];
  /** First Responders: verified responders, available ones first. */
  responders: CavalryResponder[];
  responderCount: number;
  availableNow: number;
  me: {
    signedIn: boolean;
    verified: VerificationKind[];
    cavalryVerified: boolean;
    /** May go live in at least one of this section's categories. */
    canBroadcast: boolean;
    activity: { posted: number; helping: number; helped: number; updates: number } | null;
    /** Their own responder profile, when they are a verified responder. */
    responder: CavalryResponderSelf | null;
  };
}

/** Everything one section's page shows (Rescue or First Responders). */
export async function getCavalrySectionPage(opts: {
  section: CavalrySection;
  viewerId: string | null;
  countryHint?: string | null;
}): Promise<CavalrySectionPage> {
  const { section, viewerId } = opts;
  const rescue = section === "RESCUE";
  const kinds = viewerId ? await verifiedKinds(viewerId) : [];
  const blocked = viewerId ? await getHiddenIds(viewerId) : [];
  const code = await viewerCountryCode(viewerId, opts.countryHint ?? null);
  const country = code
    ? await prisma.country.findFirst({ where: { code }, select: { id: true, name: true, code: true } })
    : null;

  const [cats, requests, openByKind, local, volunteering, organizations, responders, responderCount, activity, self] =
    await Promise.all([
      listPublicCategories(viewerId ? kinds : null, { section }),
      listAidRequests({ viewerId, section, sort: "urgent", take: 5, blockedIds: blocked }),
      aidOpenByKind(section),
      country
        ? listAidRequests({ viewerId, section, countryId: country.id, sort: "urgent", take: 6, blockedIds: blocked })
        : Promise.resolve({ items: [] as AidRequestCard[] }),
      rescue
        ? listAidRequests({ viewerId, section, needsVolunteers: true, sort: "urgent", take: 6, blockedIds: blocked })
        : Promise.resolve({ items: [] as AidRequestCard[] }),
      rescue ? listCavalryOrganizations() : Promise.resolve([] as CavalryOrganization[]),
      rescue ? Promise.resolve([] as CavalryResponderSelf[]) : listCavalryResponders(),
      prisma.verificationApplication.count({
        where: { kind: "RESPONDER", status: "APPROVED", user: { isActive: true, bannedAt: null } },
      }),
      viewerId ? aidActivity(viewerId, section) : Promise.resolve(null),
      viewerId && kinds.includes("RESPONDER")
        ? listCavalryResponders({ userId: viewerId, take: 1 }).then((l) => l[0] ?? null)
        : Promise.resolve(null),
    ]);

  const [open, completedStats, completedRecent] = await Promise.all([
    prisma.aidRequest.count({ where: { section, status: { in: ACTIVE_STATUSES } } }),
    aidCompletedStats([section]),
    listAidRequests({ viewerId, section, status: "completed", take: 4, blockedIds: blocked }),
  ]);
  const kindOf = CAVALRY_LIVE_KINDS[section];
  const liveRows: CavalryLiveRow[] = (
    await Promise.all(
      cats
        .filter((c) => c.liveCount > 0)
        .map(async (c) => {
          const streams = await listLive({ viewerId, categoryId: c.id, take: LIVE_PER_ROW });
          // liveCount is everyone's; a viewer who blocked someone sees fewer.
          const total = streams.length < LIVE_PER_ROW ? streams.length : Math.max(c.liveCount, streams.length);
          return { category: c, kind: kindOf[c.slug] ?? null, total, streams };
        }),
    )
  )
    .filter((r) => r.streams.length > 0)
    .sort((a, b) => b.category.viewerCount - a.category.viewerCount || b.total - a.total);
  const live = liveRows
    .flatMap((r) => r.streams)
    .sort((a, b) => b.viewerCount - a.viewerCount)
    .slice(0, LIVE_PER_SECTION);
  const liveByKind: CavalrySectionPage["liveByKind"] = {};
  for (const c of cats) {
    const kind = kindOf[c.slug];
    if (kind && !liveByKind[kind]) {
      liveByKind[kind] = { slug: c.slug, liveCount: liveRows.find((r) => r.category.id === c.id)?.total ?? 0 };
    }
  }

  const strip = ({ skills: _skills, ...r }: CavalryResponderSelf): CavalryResponder => r;
  return {
    section,
    view: { section, categories: cats, live, requests: { open, recent: requests.items } },
    liveRows,
    liveByKind,
    emergency: emergencyNumbersFor(code),
    openByKind,
    local: { country: country ? { name: country.name, code: country.code } : null, items: local.items },
    volunteering: volunteering.items,
    completed: { stats: completedStats, recent: completedRecent.items },
    organizations,
    responders: responders.map(strip),
    responderCount,
    availableNow: rescue ? 0 : await countAvailableResponders(),
    me: {
      signedIn: !!viewerId,
      verified: kinds,
      cavalryVerified: isCavalryVerified(kinds),
      canBroadcast: cats.some((c) => c.canBroadcast === true),
      activity,
      responder: self,
    },
  };
}
