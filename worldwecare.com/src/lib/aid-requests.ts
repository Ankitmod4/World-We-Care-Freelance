/**
 * Cavalry part 2, member side: Rescue help requests and First
 * Responders incident reports (docs/features/cavalry.md).
 *
 * One table, two sections:
 *   RESCUE            "I need help" / "this person or animal needs help":
 *                     food, shelter, an injured animal. Any member may
 *                     volunteer when the author asks for volunteers
 *                     (question 3.6, our suggestion).
 *   FIRST_RESPONDERS  "This is happening": a disaster, an accident, a
 *                     fire. Any member may report one; only verified
 *                     first responders may respond (requirement: keep
 *                     untrained people out of danger).
 *
 * Every incident carries the emergency number for its country, because
 * World We Care is not an emergency service and must never look like a
 * substitute for one.
 *
 * Status:
 *   PENDING      held: a banned word in the title or text.
 *   OPEN         visible, asking for help.
 *   IN_PROGRESS  someone is on it (the author says so).
 *   RESOLVED     done.
 *   CLOSED       withdrawn by the author, or closed by an admin.
 *   REMOVED      taken down by a moderator.
 */

import type { AidStatus, AidUrgency, AidVolunteerStatus, CavalrySection, Prisma, VerificationKind } from "@prisma/client";
import { prisma } from "./db";
import { gateFor, hidesSensitive, viewerPref, type ContentGate } from "./sensitive";
import { containsBannedWord, getMasker } from "./banned-words";
import { createForAdminsAllowed } from "./admin-notifications";
import { createManyUserNotifications, createUserNotification } from "./notifications";
import { getHiddenIds } from "./blocks";
import { emergencyNumbersFor, type EmergencyNumbers } from "./emergency-numbers";
import { verifiedKinds } from "./verifications";
import { AID_LIMITS, AID_URGENCIES, isAidReportReason, isKindFor } from "./aid-kinds";
import type { AdminPermission } from "./admin-permissions";
import { boundingBox, distanceKm, isValidCoordinate } from "./geocode";
import { aidAcceptsDonations } from "./aid-donation-target";

export class AidError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
    this.name = "AidError";
  }
}

/** The admin permission that moderates each section. */
export const SECTION_PERMISSION: Record<CavalrySection, AdminPermission> = {
  RESCUE: "rescue.manage",
  FIRST_RESPONDERS: "responders.manage",
};

export const ACTIVE_STATUSES: AidStatus[] = ["OPEN", "IN_PROGRESS"];
export const DONE_STATUSES: AidStatus[] = ["RESOLVED", "CLOSED"];
const PAGE = 20;

export function isSection(v: unknown): v is CavalrySection {
  return v === "RESCUE" || v === "FIRST_RESPONDERS";
}

function isUrgency(v: unknown): v is AidUrgency {
  return typeof v === "string" && (AID_URGENCIES as readonly string[]).includes(v);
}

/* ── shapes ────────────────────────────────────────────────────── */

export interface AidCountry {
  id: string;
  name: string;
  code: string;
  emojiFlag: string | null;
}

export interface AidRequestCard {
  id: string;
  section: CavalrySection;
  kind: string;
  title: string;
  /** The first 280 characters, masked. */
  excerpt: string;
  urgency: AidUrgency;
  status: AidStatus;
  /** Only for the author: why it is PENDING. */
  heldReason: string | null;
  author: { id: string; name: string; avatarUrl: string | null; verified: VerificationKind[] } | null;
  authorName: string;
  country: AidCountry | null;
  city: string | null;
  photoUrl: string | null;
  volunteersNeeded: number;
  volunteerCount: number;
  updateCount: number;
  createdAt: string;
  updatedAt: string;
  isOwn: boolean;
  /** Content warning (lib/sensitive): may show injury, violence or death. */
  sensitive: boolean;
  /** A moderator set the warning; the author can't remove it. */
  sensitiveLocked: boolean;
  /** NONE as normal; WARN behind "Sensitive content: tap to view"; SIGN_IN signed out (members are 18+), photo left out. */
  contentGate: ContentGate;
  /** Only in a "near me" list: km from the position the viewer sent (not saved). The request's own spot is rounded to about 1 km. */
  distanceKm?: number;
}

export interface AidUpdateDto {
  id: string;
  authorId: string | null;
  authorName: string;
  authorRole: string;
  body: string;
  statusChange: AidStatus | null;
  createdAt: string;
  canDelete: boolean;
}

export interface AidVolunteerDto {
  id: string;
  userId: string;
  name: string;
  avatarUrl: string | null;
  verified: VerificationKind[];
  status: AidVolunteerStatus;
  /** Only the request's author sees the message. */
  message: string | null;
  createdAt: string;
}

export interface AidRequestDetail extends AidRequestCard {
  /** Full text: unmasked for the author (so an edit doesn't save the mask), masked for everyone else. */
  body: string;
  lat: number | null;
  lng: number | null;
  photoConsent: boolean;
  liveStream: { slug: string; title: string; status: "IDLE" | "LIVE" | "ENDED" } | null;
  /** An open Rescue request by a verified rescue organisation: others may give towards it (when payments are on). */
  acceptsDonations: boolean;
  resolvedAt: string | null;
  closedAt: string | null;
  /** The number to call for this place, shown before anything else. */
  emergency: EmergencyNumbers & { fallback: boolean; alternate: string | null };
  updates: AidUpdateDto[];
  /** The author sees everyone who offered; others see the accepted ones. */
  volunteers: AidVolunteerDto[];
  me: {
    /** My own offer, if any. */
    volunteer: { id: string; status: AidVolunteerStatus } | null;
    /** Why I can't volunteer, or null when I can. */
    volunteerBlockedReason: string | null;
    canUpdate: boolean;
    /** The author: open, in progress, resolved, closed. */
    canChangeStatus: boolean;
    canEdit: boolean;
    canReport: boolean;
    reported: boolean;
    /** The organisation that posted it: may read the gifts towards it (GET …/[id]/donations). */
    canSeeGifts: boolean;
  };
}

const CARD_SELECT = {
  id: true,
  sensitive: true,
  sensitiveLocked: true,
  section: true,
  kind: true,
  title: true,
  body: true,
  urgency: true,
  status: true,
  heldReason: true,
  authorId: true,
  authorNameSnapshot: true,
  countryId: true,
  city: true,
  photoUrl: true,
  photoConsent: true,
  volunteersNeeded: true,
  volunteerCount: true,
  updateCount: true,
  createdAt: true,
  updatedAt: true,
  author: { select: { id: true, displayName: true, avatarUrl: true, isActive: true, bannedAt: true } },
} satisfies Prisma.AidRequestSelect;

type CardRow = Prisma.AidRequestGetPayload<{ select: typeof CARD_SELECT }>;

async function countriesById(ids: (string | null)[]): Promise<Map<string, AidCountry>> {
  const clean = [...new Set(ids.filter((v): v is string => !!v))];
  if (!clean.length) return new Map();
  const rows = await prisma.country.findMany({
    where: { id: { in: clean } },
    select: { id: true, name: true, code: true, emojiFlag: true },
  });
  return new Map(rows.map((r) => [r.id, r]));
}

async function badgesFor(userIds: (string | null)[]): Promise<Map<string, VerificationKind[]>> {
  const ids = [...new Set(userIds.filter((v): v is string => !!v))];
  const out = new Map<string, VerificationKind[]>();
  if (!ids.length) return out;
  const rows = await prisma.verificationApplication.findMany({
    where: { userId: { in: ids }, status: "APPROVED" },
    select: { userId: true, kind: true },
  });
  for (const r of rows) out.set(r.userId, [...(out.get(r.userId) ?? []), r.kind]);
  return out;
}

async function toCards(rows: CardRow[], viewerId: string | null): Promise<AidRequestCard[]> {
  const [mask, countries, badges, pref] = await Promise.all([
    getMasker(),
    countriesById(rows.map((r) => r.countryId)),
    badgesFor(rows.map((r) => r.authorId)),
    viewerPref(viewerId),
  ]);
  return rows.map((r) => {
    const isOwn = !!viewerId && r.authorId === viewerId;
    const contentGate = gateFor(r.sensitive, pref, isOwn);
    const live = r.author && r.author.isActive && !r.author.bannedAt ? r.author : null;
    return {
      id: r.id,
      section: r.section,
      kind: r.kind,
      title: isOwn ? r.title : mask(r.title),
      excerpt: mask(r.body.length > 280 ? `${r.body.slice(0, 279)}…` : r.body),
      urgency: r.urgency,
      status: r.status,
      heldReason: isOwn ? r.heldReason : null,
      author: live
        ? { id: live.id, name: live.displayName, avatarUrl: live.avatarUrl, verified: badges.get(live.id) ?? [] }
        : null,
      authorName: live?.displayName ?? r.authorNameSnapshot,
      country: r.countryId ? (countries.get(r.countryId) ?? null) : null,
      city: r.city,
      // A photo is only ever shown with the author's consent tick.
      // Signed out and marked sensitive: no photo (members are 18+).
      photoUrl: r.photoConsent && contentGate !== "SIGN_IN" ? r.photoUrl : null,
      volunteersNeeded: r.volunteersNeeded,
      volunteerCount: r.volunteerCount,
      updateCount: r.updateCount,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
      isOwn,
      sensitive: r.sensitive,
      sensitiveLocked: r.sensitiveLocked,
      contentGate,
    };
  });
}

/* ── reading ───────────────────────────────────────────────────── */

/** done = resolved or closed; completed = resolved only; closed = closed without being resolved. */
export type AidListStatus = "active" | "done" | "completed" | "closed" | "all";

/** "Near me": the viewer's position, sent by the browser or phone and never saved. */
export interface AidNear {
  lat: number;
  lng: number;
  /** Radius in km (1 to 2000). */
  km: number;
}

export const AID_NEAR_DEFAULT_KM = 100;

export interface AidListQuery {
  viewerId: string | null;
  section?: CavalrySection | null;
  status?: AidListStatus;
  kind?: string | null;
  countryId?: string | null;
  urgency?: AidUrgency | null;
  q?: string | null;
  /** My own requests, any status (held ones included). */
  mine?: boolean;
  /** Requests I offered to help with. */
  volunteering?: boolean;
  /** Only requests still short of the volunteers they asked for. */
  needsVolunteers?: boolean;
  sort?: "new" | "urgent";
  /** Nearest first, only requests with a location within `near.km`; overrides `sort`. */
  near?: AidNear | null;
  cursor?: string | null;
  blockedIds?: string[];
  take?: number;
}

const URGENCY_RANK: Record<AidUrgency, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };

export async function listAidRequests(q: AidListQuery): Promise<{ items: AidRequestCard[]; nextCursor: string | null }> {
  const take = Math.min(50, Math.max(1, q.take ?? PAGE));
  const offset = q.cursor && /^o:\d{1,6}$/.test(q.cursor) ? Number(q.cursor.slice(2)) : 0;
  const statusWhere: Prisma.AidRequestWhereInput =
    q.mine && q.viewerId
      ? { status: { not: "REMOVED" } }
      : q.status === "done"
        ? { status: { in: DONE_STATUSES } }
        : q.status === "completed"
          ? { status: "RESOLVED" }
          : q.status === "closed"
            ? { status: "CLOSED" }
        : q.status === "all"
          ? { status: { in: [...ACTIVE_STATUSES, ...DONE_STATUSES] } }
          : { status: { in: ACTIVE_STATUSES } };
  const text = q.q?.trim().slice(0, 100);
  const where: Prisma.AidRequestWhereInput = {
    ...statusWhere,
    ...(q.section ? { section: q.section } : {}),
    ...(q.kind && q.section && isKindFor(q.section, q.kind) ? { kind: q.kind } : {}),
    ...(q.countryId ? { countryId: q.countryId } : {}),
    ...(q.urgency ? { urgency: q.urgency } : {}),
    ...(text ? { OR: [{ title: { contains: text } }, { body: { contains: text } }, { city: { contains: text } }] } : {}),
    ...(q.mine && q.viewerId ? { authorId: q.viewerId } : {}),
    ...(q.volunteering && q.viewerId
      ? { volunteers: { some: { userId: q.viewerId, status: { in: ["OFFERED", "ACCEPTED"] } } } }
      : {}),
    ...(q.blockedIds?.length && !q.mine ? { NOT: { authorId: { in: q.blockedIds } } } : {}),
    ...(q.needsVolunteers
      ? { volunteersNeeded: { gt: prisma.aidRequest.fields.volunteerCount } }
      : {}),
  };
  // "Don't show sensitive content": left out of lists, except their own and ones they help with.
  if (!q.mine && !q.volunteering && hidesSensitive(await viewerPref(q.viewerId))) {
    where.AND = [{ OR: [{ sensitive: false }, ...(q.viewerId ? [{ authorId: q.viewerId }] : [])] }];
  }

  const centre = q.near && isValidCoordinate(q.near.lat, q.near.lng) ? q.near : null;
  if (centre) return nearestAid(where, centre, offset, take, q.viewerId);

  let rows: CardRow[];
  if (q.sort === "urgent") {
    // Urgency is an enum stored in declaration order (LOW first), so
    // sort it here: fetch a bounded window and order in memory.
    const window = await prisma.aidRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 500,
      select: CARD_SELECT,
    });
    window.sort((a, b) => URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency] || +b.createdAt - +a.createdAt);
    rows = window.slice(offset, offset + take + 1);
  } else {
    rows = await prisma.aidRequest.findMany({
      where,
      // Completed ones: most recently finished first.
      orderBy: q.status === "completed" ? [{ resolvedAt: "desc" }, { id: "desc" }] : [{ createdAt: "desc" }, { id: "desc" }],
      skip: offset,
      take: take + 1,
      select: CARD_SELECT,
    });
  }
  const more = rows.length > take;
  const items = await toCards(rows.slice(0, take), q.viewerId);
  return { items, nextCursor: more ? `o:${offset + take}` : null };
}

/**
 * Nearest first, the way places.ts does it: the box narrows the rows in
 * SQL (requests without a location drop out), the distance is ranked
 * here over bare coordinates, and only the page's cards are loaded.
 */
async function nearestAid(
  where: Prisma.AidRequestWhereInput,
  centre: AidNear,
  offset: number,
  take: number,
  viewerId: string | null,
): Promise<{ items: AidRequestCard[]; nextCursor: string | null }> {
  const km = Math.min(2000, Math.max(1, centre.km || AID_NEAR_DEFAULT_KM));
  const box = boundingBox(centre.lat, centre.lng, km);
  const candidates = await prisma.aidRequest.findMany({
    where: { ...where, lat: { gte: box.minLat, lte: box.maxLat }, lng: { gte: box.minLng, lte: box.maxLng } },
    orderBy: { createdAt: "desc" },
    take: 2000,
    select: { id: true, lat: true, lng: true },
  });
  const from = { latitude: centre.lat, longitude: centre.lng };
  const ranked = candidates
    .map((c) => ({
      id: c.id,
      km: isValidCoordinate(c.lat, c.lng) ? distanceKm(from, { latitude: c.lat as number, longitude: c.lng as number }) : Infinity,
    }))
    .filter((c) => c.km <= km)
    .sort((a, b) => a.km - b.km);
  const page = ranked.slice(offset, offset + take);
  const rows = page.length
    ? await prisma.aidRequest.findMany({ where: { id: { in: page.map((p) => p.id) } }, select: CARD_SELECT })
    : [];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const ordered = page.map((p) => byId.get(p.id)).filter((r): r is CardRow => !!r);
  const kmOf = new Map(page.map((p) => [p.id, p.km]));
  const items = (await toCards(ordered, viewerId)).map((c) => ({ ...c, distanceKm: Math.round((kmOf.get(c.id) ?? 0) * 10) / 10 }));
  return { items, nextCursor: ranked.length > offset + take ? `o:${offset + take}` : null };
}

/** Open counts per section, and the most urgent few, for the Cavalry hub. */
export async function aidSummary(viewerId: string | null, blockedIds: string[] = []) {
  const [counts, rescue, responders] = await Promise.all([
    prisma.aidRequest.groupBy({
      by: ["section"],
      where: { status: { in: ACTIVE_STATUSES } },
      _count: { _all: true },
    }),
    listAidRequests({ viewerId, section: "RESCUE", sort: "urgent", take: 5, blockedIds }),
    listAidRequests({ viewerId, section: "FIRST_RESPONDERS", sort: "urgent", take: 5, blockedIds }),
  ]);
  const open = (s: CavalrySection) => counts.find((c) => c.section === s)?._count._all ?? 0;
  return {
    RESCUE: { open: open("RESCUE"), recent: rescue.items },
    FIRST_RESPONDERS: { open: open("FIRST_RESPONDERS"), recent: responders.items },
  };
}

/** Open requests or incidents per kind, for a section's tiles. */
export async function aidOpenByKind(section: CavalrySection): Promise<Record<string, number>> {
  const rows = await prisma.aidRequest.groupBy({
    by: ["kind"],
    where: { section, status: { in: ACTIVE_STATUSES } },
    _count: { _all: true },
  });
  return Object.fromEntries(rows.map((r) => [r.kind, r._count._all]));
}

/**
 * One member's part in a section, for "Your activity": what they
 * posted, what they are helping with now, what they helped finish and
 * the updates they wrote.
 */
export async function aidActivity(userId: string, section: CavalrySection) {
  const [posted, helping, helped, updates] = await Promise.all([
    prisma.aidRequest.count({ where: { authorId: userId, section, status: { not: "REMOVED" } } }),
    prisma.aidVolunteer.count({
      where: { userId, status: { in: ["OFFERED", "ACCEPTED"] }, request: { section, status: { in: ACTIVE_STATUSES } } },
    }),
    prisma.aidVolunteer.count({ where: { userId, status: "ACCEPTED", request: { section, status: "RESOLVED" } } }),
    prisma.aidUpdate.count({ where: { authorId: userId, removedAt: null, request: { section } } }),
  ]);
  return { posted, helping, helped, updates };
}

/** Why `userId` can't volunteer on this request, or null. */
async function volunteerBlock(
  r: { section: CavalrySection; status: AidStatus; authorId: string | null; volunteersNeeded: number; volunteerCount: number },
  userId: string,
  kinds: VerificationKind[],
): Promise<string | null> {
  if (r.authorId === userId) return "This is your own request.";
  if (!ACTIVE_STATUSES.includes(r.status)) return "This request isn't open any more.";
  if (r.section === "FIRST_RESPONDERS") {
    if (!kinds.includes("RESPONDER")) {
      return "Only verified first responders can respond to incidents. Apply under Settings → Verification.";
    }
    return null;
  }
  if (r.volunteersNeeded <= 0) return "This request isn't asking for volunteers.";
  // Offers stop once enough have been accepted (the form promises it).
  if (r.volunteerCount >= r.volunteersNeeded) return "Enough volunteers have been accepted for this.";
  return null;
}

function updateRole(
  r: { authorId: string | null; section: CavalrySection },
  userId: string,
  kinds: VerificationKind[],
  acceptedVolunteer: boolean,
): string | null {
  if (r.authorId === userId) return "AUTHOR";
  if (acceptedVolunteer) {
    // An incident's responders must still be verified: one whose
    // verification was suspended keeps no access to it.
    if (r.section !== "FIRST_RESPONDERS") return "VOLUNTEER";
    if (kinds.includes("RESPONDER")) return "RESPONDER";
  }
  if (kinds.includes("RESPONDER")) return "RESPONDER";
  if (kinds.includes("ORGANIZATION")) return "ORGANIZATION";
  return null;
}

/** Can the viewer see this request at all? Held and removed ones are the author's only. */
function visibleTo(r: { status: AidStatus; authorId: string | null }, viewerId: string | null): boolean {
  if (r.status === "PENDING") return !!viewerId && r.authorId === viewerId;
  if (r.status === "REMOVED") return false;
  return true;
}

export async function getAidRequest(id: string, viewerId: string | null): Promise<AidRequestDetail | null> {
  const r = await prisma.aidRequest.findUnique({
    where: { id },
    select: {
      ...CARD_SELECT,
      lat: true,
      lng: true,
      liveStreamId: true,
      resolvedAt: true,
      closedAt: true,
    },
  });
  if (!r || !visibleTo(r, viewerId)) return null;
  const isOwn = !!viewerId && r.authorId === viewerId;

  const [card] = await toCards([r], viewerId);
  const [mask, updates, volunteers, stream, kinds, country, reported] = await Promise.all([
    getMasker(),
    prisma.aidUpdate.findMany({
      where: { requestId: id, removedAt: null },
      orderBy: { createdAt: "asc" },
      take: 200,
      select: { id: true, authorId: true, authorNameSnapshot: true, authorRole: true, body: true, statusChange: true, createdAt: true },
    }),
    prisma.aidVolunteer.findMany({
      where: { requestId: id, ...(isOwn ? { status: { not: "WITHDRAWN" } } : { status: "ACCEPTED" }) },
      orderBy: { createdAt: "asc" },
      take: 200,
      select: {
        id: true,
        userId: true,
        userNameSnapshot: true,
        status: true,
        message: true,
        createdAt: true,
        user: { select: { displayName: true, avatarUrl: true } },
      },
    }),
    r.liveStreamId
      ? prisma.liveStream.findUnique({ where: { id: r.liveStreamId }, select: { slug: true, title: true, status: true } })
      : Promise.resolve(null),
    viewerId ? verifiedKinds(viewerId) : Promise.resolve([] as VerificationKind[]),
    r.countryId ? prisma.country.findUnique({ where: { id: r.countryId }, select: { code: true } }) : Promise.resolve(null),
    viewerId
      ? prisma.aidReport.count({ where: { requestId: id, reporterId: viewerId, status: "OPEN" } })
      : Promise.resolve(0),
  ]);
  const badges = await badgesFor(volunteers.map((v) => v.userId));
  const mine = viewerId
    ? await prisma.aidVolunteer.findUnique({
        where: { requestId_userId: { requestId: id, userId: viewerId } },
        select: { id: true, status: true },
      })
    : null;
  const active = ACTIVE_STATUSES.includes(r.status);
  const role = viewerId ? updateRole(r, viewerId, kinds, mine?.status === "ACCEPTED") : null;

  return {
    ...card,
    body: isOwn ? r.body : mask(r.body),
    lat: r.lat,
    lng: r.lng,
    photoConsent: r.photoConsent,
    liveStream: stream,
    acceptsDonations: aidAcceptsDonations(r, card.author ? { active: true, kinds: card.author.verified } : null),
    resolvedAt: r.resolvedAt?.toISOString() ?? null,
    closedAt: r.closedAt?.toISOString() ?? null,
    emergency: emergencyNumbersFor(country?.code ?? null),
    updates: updates.map((u) => ({
      id: u.id,
      authorId: u.authorId,
      authorName: u.authorNameSnapshot,
      authorRole: u.authorRole,
      body: mask(u.body),
      statusChange: u.statusChange,
      createdAt: u.createdAt.toISOString(),
      canDelete: !!viewerId && u.authorId === viewerId,
    })),
    volunteers: volunteers.map((v) => ({
      id: v.id,
      userId: v.userId,
      name: v.user?.displayName ?? v.userNameSnapshot,
      avatarUrl: v.user?.avatarUrl ?? null,
      verified: badges.get(v.userId) ?? [],
      status: v.status,
      message: isOwn ? v.message : null,
      createdAt: v.createdAt.toISOString(),
    })),
    me: {
      volunteer: mine,
      volunteerBlockedReason: viewerId
        ? mine && (mine.status === "OFFERED" || mine.status === "ACCEPTED")
          ? null
          : mine?.status === "DECLINED"
            ? "The person who asked has already answered your offer."
            : await volunteerBlock(r, viewerId, kinds)
        : "Sign in to help.",
      canUpdate: !!role && (active || (isOwn && r.status !== "PENDING")),
      canChangeStatus: isOwn && r.status !== "PENDING",
      canEdit: isOwn && (active || r.status === "PENDING"),
      canReport: !!viewerId && !isOwn,
      reported: reported > 0,
      canSeeGifts: isOwn && r.section === "RESCUE" && (card.author?.verified ?? []).includes("ORGANIZATION"),
    },
  };
}

/* ── writing ───────────────────────────────────────────────────── */

export interface AidInput {
  section?: unknown;
  kind?: unknown;
  title?: unknown;
  body?: unknown;
  urgency?: unknown;
  countryId?: unknown;
  city?: unknown;
  lat?: unknown;
  lng?: unknown;
  photoUrl?: unknown;
  photoConsent?: unknown;
  volunteersNeeded?: unknown;
  liveStreamSlug?: unknown;
  /** Content warning (boolean). */
  sensitive?: unknown;
}

function text(v: unknown, field: string, min: number, max: number): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (s.length < min) throw new AidError(min <= 1 ? `${field} is required.` : `${field} needs at least ${min} characters.`);
  if (s.length > max) throw new AidError(`Keep the ${field.toLowerCase()} under ${max} characters.`);
  return s;
}

/** About 1 km: enough to find the area, not the doorstep. */
function roundCoord(v: unknown, limit: number): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n) || Math.abs(n) > limit) throw new AidError("That location isn't valid.");
  return Math.round(n * 100) / 100;
}

/** Only our own uploads, never a remote URL. */
function cleanPhoto(url: unknown, consent: unknown): { photoUrl: string | null; photoConsent: boolean } {
  if (url === null || url === undefined || url === "") return { photoUrl: null, photoConsent: false };
  if (typeof url !== "string" || !url.startsWith("/uploads/") || url.includes("..") || url.length > 500) {
    throw new AidError("Upload the photo first.");
  }
  if (consent !== true) {
    throw new AidError("Confirm that everyone recognisable in the photo agreed to it being shared.");
  }
  return { photoUrl: url, photoConsent: true };
}

async function cleanCountry(v: unknown, fallback: string | null): Promise<string | null> {
  const id = typeof v === "string" && v.trim() ? v.trim() : null;
  if (!id) return fallback;
  const c = await prisma.country.findUnique({ where: { id }, select: { id: true } });
  if (!c) throw new AidError("Pick a country from the list.");
  return c.id;
}

async function cleanStream(slug: unknown, authorId: string): Promise<string | null> {
  if (slug === null || slug === undefined || slug === "") return null;
  if (typeof slug !== "string") throw new AidError("That broadcast doesn't exist.");
  const s = await prisma.liveStream.findUnique({ where: { slug: slug.trim() }, select: { id: true, ownerUserId: true } });
  if (!s || s.ownerUserId !== authorId) throw new AidError("You can only link one of your own broadcasts.");
  return s.id;
}

function cleanNeeded(v: unknown): number {
  if (v === undefined || v === null || v === "") return 0;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isInteger(n) || n < 0 || n > AID_LIMITS.volunteersNeededMax) {
    throw new AidError(`Volunteers needed must be between 0 and ${AID_LIMITS.volunteersNeededMax}.`);
  }
  return n;
}

/**
 * A new, urgent help request or incident (PDF section 8: "Rescue requests"
 * and "Emergency reports"). The section's admins hear about High and
 * Critical ones, and so do the people who can act on it in the same
 * country: verified first responders for an incident, verified rescue
 * organisations for a help request. Country only, never a location. The
 * members' own notification settings ("Cavalry") still apply to push.
 * It is not an emergency service: the emergency number is on every page.
 */
async function alertNewRequest(r: {
  id: string;
  section: CavalrySection;
  title: string;
  urgency: AidUrgency;
  countryId: string | null;
  authorId: string;
}): Promise<void> {
  if (r.urgency !== "HIGH" && r.urgency !== "CRITICAL") return;
  const incident = r.section === "FIRST_RESPONDERS";
  const critical = r.urgency === "CRITICAL";
  const mask = await getMasker();
  const title = mask(r.title).slice(0, 80);
  await createForAdminsAllowed(SECTION_PERMISSION[r.section], {
    type: "AID_REQUEST_NEW",
    title: incident
      ? `${critical ? "Critical" : "Urgent"} incident reported`
      : `${critical ? "Critical" : "Urgent"} help request`,
    message: title,
    actionUrl: `/admin/cavalry/${r.id}`,
  });
  if (!r.countryId) return;
  const helpers = await prisma.verificationApplication.findMany({
    where: {
      kind: incident ? "RESPONDER" : "ORGANIZATION",
      status: "APPROVED",
      userId: { not: r.authorId },
      user: {
        countryId: r.countryId,
        isActive: true,
        bannedAt: null,
        OR: [{ suspendedUntil: null }, { suspendedUntil: { lt: new Date() } }],
      },
    },
    select: { userId: true },
    take: 500,
  });
  const hidden = new Set(await getHiddenIds(r.authorId));
  const ids = helpers.map((h) => h.userId).filter((id) => !hidden.has(id));
  if (!ids.length) return;
  await createManyUserNotifications(ids, {
    type: "AID_UPDATE",
    title: incident
      ? `${critical ? "Critical" : "Urgent"} incident in your country`
      : `${critical ? "Critical" : "Urgent"} help request in your country`,
    body: title,
    actionUrl: `/cavalry/requests/${r.id}`,
    email: { label: "See the request" },
  });
}

async function tellModerators(id: string, section: CavalrySection, title: string): Promise<void> {
  await createForAdminsAllowed(SECTION_PERMISSION[section], {
    type: "AID_REQUEST_PENDING",
    title: section === "RESCUE" ? "A help request is waiting for review" : "An incident report is waiting for review",
    message: `"${title.slice(0, 80)}" contains a word on the banned list.`,
    actionUrl: `/admin/cavalry/${id}`,
  });
}

export async function createAidRequest(
  author: { id: string; displayName: string },
  input: AidInput,
): Promise<AidRequestDetail> {
  if (!isSection(input.section)) throw new AidError("Choose Rescue or First Responders.");
  const section = input.section;
  if (!isKindFor(section, input.kind)) throw new AidError("Choose what kind of help this is.");
  const title = text(input.title, "Title", 5, AID_LIMITS.titleMax);
  const body = text(input.body, "Description", AID_LIMITS.bodyMin, AID_LIMITS.bodyMax);
  const urgency = input.urgency === undefined ? "MEDIUM" : input.urgency;
  if (!isUrgency(urgency)) throw new AidError("Choose how urgent it is.");
  const city = typeof input.city === "string" && input.city.trim() ? text(input.city, "City", 1, AID_LIMITS.cityMax) : null;
  const user = await prisma.user.findUnique({ where: { id: author.id }, select: { countryId: true } });
  const countryId = await cleanCountry(input.countryId, user?.countryId ?? null);
  const lat = roundCoord(input.lat, 90);
  const lng = roundCoord(input.lng, 180);
  if ((lat === null) !== (lng === null)) throw new AidError("That location isn't valid.");
  const photo = cleanPhoto(input.photoUrl, input.photoConsent);
  const volunteersNeeded = cleanNeeded(input.volunteersNeeded);
  const liveStreamId = await cleanStream(input.liveStreamSlug, author.id);

  const held = await containsBannedWord(`${title}\n${body}\n${city ?? ""}`);
  const row = await prisma.aidRequest.create({
    data: {
      section,
      kind: input.kind as string,
      title,
      body,
      urgency,
      status: held ? "PENDING" : "OPEN",
      heldReason: held ? "WORDS" : null,
      authorId: author.id,
      authorNameSnapshot: author.displayName.slice(0, 120),
      countryId,
      city,
      lat,
      lng,
      ...photo,
      volunteersNeeded,
      liveStreamId,
      sensitive: input.sensitive === true,
    },
    select: { id: true },
  });
  if (held) await tellModerators(row.id, section, title);
  else await alertNewRequest({ id: row.id, section, title, urgency, countryId, authorId: author.id }).catch((err) =>
    console.warn("[aid] alert failed", err),
  );
  return (await getAidRequest(row.id, author.id))!;
}

async function ownRequest(id: string, userId: string) {
  const r = await prisma.aidRequest.findUnique({ where: { id } });
  if (!r || r.status === "REMOVED" || (r.status === "PENDING" && r.authorId !== userId)) {
    throw new AidError("That request isn't there any more.", 404);
  }
  if (r.authorId !== userId) throw new AidError("Only the person who posted this can do that.", 403);
  return r;
}

export async function updateAidRequest(id: string, userId: string, input: AidInput): Promise<AidRequestDetail> {
  const r = await ownRequest(id, userId);
  if (DONE_STATUSES.includes(r.status)) throw new AidError("Reopen it before editing.");
  const data: Prisma.AidRequestUpdateInput = {};
  if (input.kind !== undefined) {
    if (!isKindFor(r.section, input.kind)) throw new AidError("Choose what kind of help this is.");
    data.kind = input.kind;
  }
  if (input.title !== undefined) data.title = text(input.title, "Title", 5, AID_LIMITS.titleMax);
  if (input.body !== undefined) data.body = text(input.body, "Description", AID_LIMITS.bodyMin, AID_LIMITS.bodyMax);
  if (input.urgency !== undefined) {
    if (!isUrgency(input.urgency)) throw new AidError("Choose how urgent it is.");
    data.urgency = input.urgency;
  }
  if (input.city !== undefined) {
    data.city = typeof input.city === "string" && input.city.trim() ? text(input.city, "City", 1, AID_LIMITS.cityMax) : null;
  }
  if (input.countryId !== undefined) data.countryId = await cleanCountry(input.countryId, null);
  if (input.lat !== undefined || input.lng !== undefined) {
    const lat = roundCoord(input.lat, 90);
    const lng = roundCoord(input.lng, 180);
    if ((lat === null) !== (lng === null)) throw new AidError("That location isn't valid.");
    data.lat = lat;
    data.lng = lng;
  }
  if (input.photoUrl !== undefined) Object.assign(data, cleanPhoto(input.photoUrl, input.photoConsent));
  if (input.volunteersNeeded !== undefined) data.volunteersNeeded = cleanNeeded(input.volunteersNeeded);
  if (input.liveStreamSlug !== undefined) data.liveStreamId = await cleanStream(input.liveStreamSlug, userId);
  if (input.sensitive !== undefined) {
    if (typeof input.sensitive !== "boolean") throw new AidError("sensitive must be true or false.");
    if (!input.sensitive && r.sensitiveLocked) {
      throw new AidError("A moderator added the content warning, so it can't be removed.", 403);
    }
    data.sensitive = input.sensitive;
  }

  const title = (data.title as string | undefined) ?? r.title;
  const body = (data.body as string | undefined) ?? r.body;
  const city = data.city !== undefined ? (data.city as string | null) : r.city;
  const held = await containsBannedWord(`${title}\n${body}\n${city ?? ""}`);
  if (held && r.status !== "PENDING") {
    data.status = "PENDING";
    data.heldReason = "WORDS";
  } else if (!held && r.status === "PENDING" && r.heldReason === "WORDS") {
    data.status = "OPEN";
    data.heldReason = null;
  }
  await prisma.aidRequest.update({ where: { id }, data });
  if (held && r.status !== "PENDING") await tellModerators(id, r.section, title);
  return (await getAidRequest(id, userId))!;
}

async function notifyFollowers(
  requestId: string,
  exceptUserId: string | null,
  title: string,
  body: string,
  includeAuthor: boolean,
): Promise<void> {
  const r = await prisma.aidRequest.findUnique({
    where: { id: requestId },
    select: { authorId: true, volunteers: { where: { status: "ACCEPTED" }, select: { userId: true } } },
  });
  if (!r) return;
  const ids = [...r.volunteers.map((v) => v.userId), ...(includeAuthor && r.authorId ? [r.authorId] : [])].filter(
    (u) => u !== exceptUserId,
  );
  await createManyUserNotifications(ids, { type: "AID_UPDATE", title, body, actionUrl: `/cavalry/requests/${requestId}`, email: { label: "See the request", throttle: true } });
}

const STATUS_WORDS: Partial<Record<AidStatus, string>> = {
  OPEN: "is open again",
  IN_PROGRESS: "is in progress",
  RESOLVED: "has been resolved",
  CLOSED: "was closed",
};

/** The author moves their request along: OPEN ⇄ IN_PROGRESS → RESOLVED / CLOSED, and can reopen. */
export async function setAidStatus(id: string, userId: string, status: unknown, note: unknown): Promise<AidRequestDetail> {
  const r = await ownRequest(id, userId);
  if (r.status === "PENDING") throw new AidError("This is still waiting for a moderator.");
  if (status !== "OPEN" && status !== "IN_PROGRESS" && status !== "RESOLVED" && status !== "CLOSED") {
    throw new AidError("Choose open, in progress, resolved or closed.");
  }
  if (status === r.status) return (await getAidRequest(id, userId))!;
  const body =
    typeof note === "string" && note.trim() ? text(note, "Note", 1, AID_LIMITS.updateMax) : "";
  const author = await prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } });
  const now = new Date();
  await prisma.$transaction([
    prisma.aidRequest.update({
      where: { id },
      data: {
        status,
        resolvedAt: status === "RESOLVED" ? now : status === "OPEN" || status === "IN_PROGRESS" ? null : r.resolvedAt,
        closedAt: status === "CLOSED" ? now : status === "OPEN" || status === "IN_PROGRESS" ? null : r.closedAt,
        updateCount: { increment: 1 },
      },
    }),
    prisma.aidUpdate.create({
      data: {
        requestId: id,
        authorId: userId,
        authorNameSnapshot: (author?.displayName ?? r.authorNameSnapshot).slice(0, 120),
        authorRole: "AUTHOR",
        body,
        statusChange: status,
      },
    }),
  ]);
  await notifyFollowers(id, userId, `"${r.title.slice(0, 60)}" ${STATUS_WORDS[status]}`, body.slice(0, 140), false);
  return (await getAidRequest(id, userId))!;
}

/* ── volunteers ───────────────────────────────────────────────── */

async function recountVolunteers(requestId: string): Promise<void> {
  const n = await prisma.aidVolunteer.count({ where: { requestId, status: "ACCEPTED" } });
  await prisma.aidRequest.update({ where: { id: requestId }, data: { volunteerCount: n } });
}

export async function offerToHelp(
  id: string,
  user: { id: string; displayName: string },
  message: unknown,
): Promise<AidRequestDetail> {
  const r = await prisma.aidRequest.findUnique({ where: { id } });
  if (!r || !visibleTo(r, user.id)) throw new AidError("That request isn't there any more.", 404);
  const existing = await prisma.aidVolunteer.findUnique({
    where: { requestId_userId: { requestId: id, userId: user.id } },
  });
  if (existing && (existing.status === "OFFERED" || existing.status === "ACCEPTED")) {
    return (await getAidRequest(id, user.id))!;
  }
  if (existing?.status === "DECLINED") throw new AidError("The person who asked has already answered your offer.");
  const blocked = await volunteerBlock(r, user.id, await verifiedKinds(user.id));
  if (blocked) throw new AidError(blocked, 403);
  // Volunteering and responding need the participation policy, once.
  const { requireCavalryPolicy } = await import("./cavalry-policy");
  await requireCavalryPolicy(user.id);
  const msg =
    typeof message === "string" && message.trim()
      ? text(message, "Message", 1, AID_LIMITS.volunteerMessageMax)
      : null;
  await prisma.aidVolunteer.upsert({
    where: { requestId_userId: { requestId: id, userId: user.id } },
    create: { requestId: id, userId: user.id, userNameSnapshot: user.displayName.slice(0, 120), message: msg },
    update: { status: "OFFERED", message: msg, decidedAt: null, userNameSnapshot: user.displayName.slice(0, 120) },
  });
  if (r.authorId) {
    await createUserNotification({
      userId: r.authorId,
      type: "AID_UPDATE",
      title: r.section === "RESCUE" ? `${user.displayName} offered to help` : `${user.displayName} is responding`,
      body: r.title.slice(0, 140),
      actionUrl: `/cavalry/requests/${id}`,
      email: { label: "See the request", throttle: true },
    });
  }
  return (await getAidRequest(id, user.id))!;
}

export async function withdrawOffer(id: string, userId: string): Promise<AidRequestDetail | null> {
  const v = await prisma.aidVolunteer.findUnique({ where: { requestId_userId: { requestId: id, userId } } });
  if (v && (v.status === "OFFERED" || v.status === "ACCEPTED")) {
    await prisma.aidVolunteer.update({ where: { id: v.id }, data: { status: "WITHDRAWN" } });
    if (v.status === "ACCEPTED") await recountVolunteers(id);
  }
  return getAidRequest(id, userId);
}

/** The author accepts or declines an offer. */
export async function decideOffer(
  id: string,
  authorId: string,
  volunteerId: string,
  action: unknown,
): Promise<AidRequestDetail> {
  const r = await ownRequest(id, authorId);
  if (action !== "accept" && action !== "decline") throw new AidError("Accept or decline.");
  const v = await prisma.aidVolunteer.findFirst({ where: { id: volunteerId, requestId: id } });
  if (!v || v.status === "WITHDRAWN") throw new AidError("That offer was withdrawn.", 404);
  const status: AidVolunteerStatus = action === "accept" ? "ACCEPTED" : "DECLINED";
  if (
    status === "ACCEPTED" &&
    v.status !== "ACCEPTED" &&
    r.section === "RESCUE" &&
    r.volunteersNeeded > 0 &&
    r.volunteerCount >= r.volunteersNeeded
  ) {
    throw new AidError(`You asked for ${r.volunteersNeeded} and have accepted that many. Raise the number on your request to accept more.`);
  }
  if (v.status !== status) {
    await prisma.aidVolunteer.update({ where: { id: v.id }, data: { status, decidedAt: new Date() } });
    await recountVolunteers(id);
    await createUserNotification({
      userId: v.userId,
      type: "AID_UPDATE",
      title: action === "accept" ? "Your offer to help was accepted" : "Your offer to help was declined",
      body:
        action === "accept"
          ? `"${r.title.slice(0, 80)}". Message ${r.authorNameSnapshot} to arrange the details.`
          : `"${r.title.slice(0, 80)}". Thank you for offering.`,
      actionUrl: `/cavalry/requests/${id}`,
      email: { label: "See the request" },
    });
  }
  return (await getAidRequest(id, authorId))!;
}

/* ── updates ──────────────────────────────────────────────────── */

export async function addAidUpdate(
  id: string,
  user: { id: string; displayName: string },
  rawBody: unknown,
): Promise<AidRequestDetail> {
  const r = await prisma.aidRequest.findUnique({ where: { id } });
  if (!r || !visibleTo(r, user.id) || r.status === "PENDING") throw new AidError("That request isn't there any more.", 404);
  const isOwn = r.authorId === user.id;
  if (!ACTIVE_STATUSES.includes(r.status) && !isOwn) throw new AidError("This request is closed.");
  const kinds = await verifiedKinds(user.id);
  const accepted =
    (await prisma.aidVolunteer.count({ where: { requestId: id, userId: user.id, status: "ACCEPTED" } })) > 0;
  const role = updateRole(r, user.id, kinds, accepted);
  if (!role) {
    throw new AidError(
      "Updates come from the person who posted this, accepted volunteers, and verified responders and organisations.",
      403,
    );
  }
  const body = text(rawBody, "Update", 2, AID_LIMITS.updateMax);
  await prisma.$transaction([
    prisma.aidUpdate.create({
      data: { requestId: id, authorId: user.id, authorNameSnapshot: user.displayName.slice(0, 120), authorRole: role, body },
    }),
    prisma.aidRequest.update({ where: { id }, data: { updateCount: { increment: 1 } } }),
  ]);
  const mask = await getMasker();
  await notifyFollowers(id, user.id, `New update on "${r.title.slice(0, 60)}"`, mask(body).slice(0, 140), true);
  return (await getAidRequest(id, user.id))!;
}

export async function deleteAidUpdate(id: string, updateId: string, userId: string): Promise<AidRequestDetail | null> {
  const u = await prisma.aidUpdate.findFirst({ where: { id: updateId, requestId: id, removedAt: null } });
  if (!u) throw new AidError("That update isn't there any more.", 404);
  if (u.authorId !== userId) throw new AidError("You can only delete your own updates.", 403);
  await prisma.$transaction([
    prisma.aidUpdate.delete({ where: { id: u.id } }),
    prisma.aidRequest.update({ where: { id }, data: { updateCount: { decrement: 1 } } }),
  ]);
  return getAidRequest(id, userId);
}

/* ── reports ──────────────────────────────────────────────────── */

export async function reportAidRequest(
  id: string,
  reporterId: string,
  reason: unknown,
  notes: unknown,
): Promise<{ ok: true; alreadyReported: boolean }> {
  const r = await prisma.aidRequest.findUnique({ where: { id }, select: { id: true, status: true, authorId: true, section: true, title: true } });
  if (!r || !visibleTo(r, reporterId)) throw new AidError("That request isn't there any more.", 404);
  if (r.authorId === reporterId) throw new AidError("You can't report your own request.");
  if (!isAidReportReason(reason)) throw new AidError("Choose a reason.");
  const n = typeof notes === "string" && notes.trim() ? text(notes, "Notes", 1, AID_LIMITS.reportNotesMax) : null;
  const existing = await prisma.aidReport.findFirst({ where: { requestId: id, reporterId, status: "OPEN" } });
  if (existing) return { ok: true, alreadyReported: true };
  await prisma.aidReport.create({ data: { requestId: id, reporterId, reason, notes: n, openKey: id } });
  await createForAdminsAllowed(SECTION_PERMISSION[r.section], {
    type: "AID_REQUEST_REPORTED",
    title: r.section === "RESCUE" ? "A help request was reported" : "An incident report was reported",
    message: `"${r.title.slice(0, 80)}": ${reason.toLowerCase()}`,
    actionUrl: `/admin/cavalry/${id}`,
  });
  return { ok: true, alreadyReported: false };
}

/* ── account deletion and export ─────────────────────────────── */

/**
 * Before a member's account goes: requests they posted keep their text
 * under the name snapshot (other people's updates and offers hang off
 * them), their offers go with them (FK cascade), so recount the
 * requests they had been accepted on.
 */
export async function aidBeforeAccountDelete(userId: string): Promise<void> {
  const accepted = await prisma.aidVolunteer.findMany({
    where: { userId, status: "ACCEPTED" },
    select: { requestId: true },
  });
  await prisma.aidVolunteer.deleteMany({ where: { userId } });
  for (const a of accepted) await recountVolunteers(a.requestId).catch(() => undefined);
  await prisma.aidReport.updateMany({ where: { reporterId: userId }, data: { reporterId: null } });
  // Their open requests close: a request nobody can answer any more
  // would mislead whoever reads it. Finished ones stay as a record.
  await prisma.aidRequest.updateMany({
    where: { authorId: userId, status: { in: ["PENDING", "OPEN", "IN_PROGRESS"] } },
    data: { status: "CLOSED", closedAt: new Date() },
  });
  // Photos go: they may show people, and the person who vouched for
  // their consent is gone. The upload becomes unreferenced and the
  // account deletion's media sweep removes the file.
  await prisma.aidRequest.updateMany({
    where: { authorId: userId },
    data: { authorNameSnapshot: "Deleted member", photoUrl: null, photoConsent: false },
  });
  await prisma.aidUpdate.updateMany({ where: { authorId: userId }, data: { authorNameSnapshot: "Deleted member" } });
}

export async function aidForExport(userId: string) {
  const [requests, volunteering, updates, reports] = await Promise.all([
    prisma.aidRequest.findMany({
      where: { authorId: userId },
      orderBy: { createdAt: "asc" },
      select: {
        id: true, section: true, kind: true, title: true, body: true, urgency: true, status: true,
        city: true, lat: true, lng: true, photoUrl: true, volunteersNeeded: true, createdAt: true, updatedAt: true,
      },
    }),
    prisma.aidVolunteer.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: { requestId: true, status: true, message: true, createdAt: true },
    }),
    prisma.aidUpdate.findMany({
      where: { authorId: userId },
      orderBy: { createdAt: "asc" },
      select: { requestId: true, authorRole: true, body: true, statusChange: true, createdAt: true },
    }),
    prisma.aidReport.findMany({
      where: { reporterId: userId },
      orderBy: { createdAt: "asc" },
      select: { requestId: true, reason: true, notes: true, status: true, createdAt: true },
    }),
  ]);
  return { requests, volunteering, updates, reportsFiled: reports };
}
