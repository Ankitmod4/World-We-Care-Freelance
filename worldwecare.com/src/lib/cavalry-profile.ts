/**
 * The Cavalry part of a member's profile: a "Verified first responder"
 * section and a "Verified rescue organisation" section, from their
 * approved verifications.
 *
 * Only what the Rescue and First Responders pages already show to
 * anyone: training, years of experience, the organisation they named,
 * when they are usually available, country. Never their documents,
 * legal name, date of birth, address, the free-text "skills" answer
 * (only the responder sees it, cavalry.ts) or an organisation's
 * registration number and contact role.
 */

import { prisma } from "./db";
import { isBlockedBy } from "./blocks";
import { listCavalryResponders } from "./cavalry";
import { canSeeProfile } from "./privacy";

export interface CavalryProfileCountry {
  name: string;
  code: string;
  emojiFlag: string | null;
}

export interface CavalryProfileResponder {
  /** RESPONDER_TRAINING keys: PARAMEDIC, FIREFIGHTER, … */
  training: string[];
  yearsExperience: number | null;
  /** The service or group they said they belong to. */
  organization: string | null;
  /** ON_CALL, WEEKENDS or OCCASIONAL. */
  availability: string | null;
  /** Their "Available now" switch is on. */
  availableNow: boolean;
  country: CavalryProfileCountry | null;
  verifiedAt: string | null;
  /** Requests and incidents they helped with that were resolved. */
  helpedCount: number;
}

export interface CavalryProfileOrganization {
  /** The name from its verification. */
  name: string;
  /** ORGANIZATION_TYPES key: CHARITY, ANIMAL_RESCUE, … */
  orgType: string | null;
  /** http(s) only. */
  website: string | null;
  country: CavalryProfileCountry | null;
  verifiedAt: string | null;
  /** Its Rescue requests that were resolved, and those still open. */
  completedCount: number;
  openCount: number;
}

export interface CavalryProfile {
  responder: CavalryProfileResponder | null;
  organization: CavalryProfileOrganization | null;
}

const NONE: CavalryProfile = { responder: null, organization: null };

function str(v: unknown, max: number): string | null {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
}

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

async function countryOf(id: string | null): Promise<CavalryProfileCountry | null> {
  if (!id) return null;
  return prisma.country.findUnique({ where: { id }, select: { name: true, code: true, emojiFlag: true } });
}

export async function getCavalryProfile(userId: string, viewerId: string | null): Promise<CavalryProfile> {
  if (await isBlockedBy(userId, viewerId)) return NONE;
  // A private profile shows these only to mutual followers, like the rest of it (lib/privacy).
  if (!(await canSeeProfile(viewerId, userId))) return NONE;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { isActive: true, bannedAt: true } });
  if (!user || !user.isActive || user.bannedAt) return NONE;

  const apps = await prisma.verificationApplication.findMany({
    where: { userId, status: "APPROVED", kind: { in: ["RESPONDER", "ORGANIZATION"] } },
    orderBy: { decidedAt: "desc" },
    select: { kind: true, details: true, countryId: true, decidedAt: true },
  });
  const orgApp = apps.find((a) => a.kind === "ORGANIZATION");
  const responderApp = apps.find((a) => a.kind === "RESPONDER");

  const [listed, helpedCount, orgCountry, completedCount, openCount] = await Promise.all([
    // The same rules as the responders list (not suspended, and so on).
    responderApp ? listCavalryResponders({ userId, take: 1 }).then((l) => l[0] ?? null) : Promise.resolve(null),
    responderApp
      ? prisma.aidVolunteer.count({ where: { userId, status: "ACCEPTED", request: { status: "RESOLVED" } } })
      : Promise.resolve(0),
    orgApp ? countryOf(orgApp.countryId) : Promise.resolve(null),
    orgApp ? prisma.aidRequest.count({ where: { authorId: userId, section: "RESCUE", status: "RESOLVED" } }) : Promise.resolve(0),
    orgApp
      ? prisma.aidRequest.count({ where: { authorId: userId, section: "RESCUE", status: { in: ["OPEN", "IN_PROGRESS"] } } })
      : Promise.resolve(0),
  ]);

  let organization: CavalryProfileOrganization | null = null;
  if (orgApp) {
    const d = (orgApp.details && typeof orgApp.details === "object" ? orgApp.details : {}) as Record<string, unknown>;
    const name = str(d.orgName, 160);
    if (name) {
      organization = {
        name,
        orgType: str(d.orgType, 40),
        website: safeUrl(d.website),
        country: orgCountry,
        verifiedAt: orgApp.decidedAt?.toISOString() ?? null,
        completedCount,
        openCount,
      };
    }
  }

  const responder: CavalryProfileResponder | null = listed
    ? {
        training: listed.training,
        yearsExperience: listed.yearsExperience,
        organization: listed.organization,
        availability: listed.availability,
        availableNow: !!listed.availableUntil,
        country: listed.country,
        verifiedAt: responderApp?.decidedAt?.toISOString() ?? null,
        helpedCount,
      }
    : null;

  return { responder, organization };
}
