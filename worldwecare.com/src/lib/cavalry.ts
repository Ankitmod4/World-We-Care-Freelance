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

import type { CavalrySection, VerificationKind } from "@prisma/client";
import { prisma } from "./db";
import { listPublicCategories, type PublicLiveCategory } from "./live-categories";
import { listLive, type StreamCard } from "./live-streams";
import { emergencyNumbersFor, type EmergencyNumbers } from "./emergency-numbers";
import { isCavalryVerified } from "./broadcast-rules";
import { verifiedKinds } from "./verifications";
import { aidSummary, type AidRequestCard } from "./aid-requests";
import { getHiddenIds } from "./blocks";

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
