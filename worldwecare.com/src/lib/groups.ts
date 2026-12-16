/**
 * Groups (docs/features/groups.md).
 *
 * Members gather around a cause. A group:
 *  - has a category, a cover, a short tagline and an "about";
 *  - runs MISSIONS, which are campaigns started in the group
 *    (Campaign.groupId): something to turn up and help with, at a time
 *    and a place, that can ask for a number of responders (rule 8). A
 *    mission takes no donations. It goes through the campaign review
 *    like any other.
 *    "Current" = published and not past its end date; "past" = ended;
 *  - collects PETITIONS its members post into it, so one person's
 *    petition gets the weight of the group's numbers. The petition's
 *    page lists the groups behind it.
 *
 * RULES THAT ARE NOT OBVIOUS FROM THE TYPES:
 *
 *  1. A NEW GROUP LANDS PENDING. Anyone can create one, an admin
 *     approves it before anybody else can see or join it. Same as
 *     petitions: a public page that speaks for "a group of members"
 *     is worth a look first.
 *
 *  2. ONE PETITION PER MEMBER PER GROUP PER WEEK. Counted from the
 *     member's latest post in that group, removed ones included —
 *     removing a post must not hand its author a fresh allowance.
 *
 *  3. ONLY LIVE PETITIONS. A pending petition could otherwise reach
 *     hundreds of people through a group before review, and a closed
 *     one has nothing left to ask for.
 *
 *  4. COUNTS ARE RECOUNTED, NEVER INCREMENTED, like everywhere else.
 *
 *  5. EVERY APPROVED GROUP HAS ONE CHAT ROOM (ChatRoom.groupId, tier
 *     GROUP). Group membership IS chat membership: joining the group
 *     adds you to the room, leaving takes you out, and the room cannot
 *     be joined or left on its own. `ensureGroupRoom` creates it and
 *     brings the member list into line; it is safe to call any time.
 *
 *  6. A POSTED PETITION IS PUT TO A VOTE. Posting opens a poll (the
 *     poster's own vote counts as "support"). The group backs it once
 *     at least two thirds of its CURRENT members vote to support it
 *     (`supportNeeded`). That moment is stored (endorsedAt) and stays:
 *     a group that grows later doesn't take its support back. Until
 *     then it is a member-only "up for a vote" item; only backed
 *     petitions show as "Supported by" on the petition and count in
 *     the group's numbers. Leaving or being removed deletes a member's
 *     votes, and the remaining votes are checked again (a smaller group
 *     needs fewer).
 *
 *  7. REMOVING A MEMBER (owner or moderator) also takes every petition
 *     that member posted out of the group — backed ones included — and
 *     keeps them out: they can't rejoin until let back in. Their
 *     responses to the group's missions go too, unless they responded
 *     as a verified responder (who may respond without being a member).
 *
 *  8. WHO RESPONDS TO A MISSION: the group's members, and any member
 *     with an approved RESPONDER verification, in the group or not.
 *     Not the person who started it (they're running it). Responses
 *     stop once `respondersNeeded` is reached, and when it has ended.
 *     The list of who's coming is shown to the organiser, the group's
 *     members and the responders; everyone else sees the count.
 */

import { Prisma, type GroupRole, type GroupStatus } from "@prisma/client";
import { prisma } from "./db";
import { slugify } from "./geography-admin";
import { getMasker, maskFields } from "./banned-words";
import { createForAdminsAllowed } from "./admin-notifications";
import { createUserNotification } from "./notifications";
import { isVerified } from "./verifications";
import { isOwnUpload } from "./local-path";
import { getUploadBase } from "./settings";

/** What members write in these, for the banned-words list. */
export const GROUP_TEXT = ["name", "tagline", "about"] as const;

export const MAX_NAME = 80;
export const MAX_TAGLINE = 160;
export const MAX_ABOUT = 5000;
export const MAX_NOTE = 280;
/** Rule 2: one petition per member per group per this many days. */
export const PETITION_COOLDOWN_DAYS = 7;
const COOLDOWN_MS = PETITION_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

/** Rule 6: votes to support needed for the group to back a petition — two thirds of its members, rounded up. */
export function supportNeeded(memberCount: number): number {
  return Math.max(1, Math.ceil((memberCount * 2) / 3));
}

const runsGroup = (role: GroupRole | null | undefined) => role === "OWNER" || role === "MODERATOR";

const CATEGORY_SELECT = { id: true, name: true, slug: true, emoji: true, color: true } as const;

/** Missions still running: published, and no end date or one still ahead. */
function liveMissionWhere(now = new Date()): Prisma.CampaignWhereInput {
  return { status: "PUBLISHED", OR: [{ endsAt: null }, { endsAt: { gt: now } }] };
}

const CARD_SELECT = {
  id: true,
  slug: true,
  name: true,
  tagline: true,
  coverUrl: true,
  status: true,
  memberCount: true,
  createdAt: true,
  category: { select: CATEGORY_SELECT },
} as const;

type CardRow = Prisma.GroupGetPayload<{ select: typeof CARD_SELECT }>;

export interface GroupCard {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  coverUrl: string | null;
  status: GroupStatus;
  memberCount: number;
  /** Missions running right now. */
  liveMissions: number;
  category: { id: string; name: string; slug: string; emoji: string | null; color: string | null } | null;
  createdAt: string;
  /** The viewer's place in it, or null when they are not a member. */
  myRole: GroupRole | null;
}

async function toCards(rows: CardRow[], viewerId?: string | null): Promise<GroupCard[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [missions, mine] = await Promise.all([
    prisma.campaign.groupBy({
      by: ["groupId"],
      where: { groupId: { in: ids }, ...liveMissionWhere() },
      _count: { _all: true },
    }),
    viewerId
      ? prisma.groupMember.findMany({ where: { userId: viewerId, groupId: { in: ids } }, select: { groupId: true, role: true } })
      : [],
  ]);
  const live = new Map(missions.map((m) => [m.groupId, m._count._all]));
  const roles = new Map(mine.map((m) => [m.groupId, m.role]));
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    tagline: r.tagline,
    coverUrl: r.coverUrl,
    status: r.status,
    memberCount: r.memberCount,
    liveMissions: live.get(r.id) ?? 0,
    category: r.category,
    createdAt: r.createdAt.toISOString(),
    myRole: roles.get(r.id) ?? null,
  }));
}

/* ── categories ─────────────────────────────────────────────── */

export interface PublicGroupCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  emoji: string | null;
  color: string | null;
  /** Approved groups filed under it. */
  groupCount: number;
}

/** Active categories with how many approved groups each holds. Empty ones included: they are the prompt. */
export async function listGroupCategories(): Promise<PublicGroupCategory[]> {
  const [cats, counts] = await Promise.all([
    prisma.groupCategory.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, slug: true, description: true, emoji: true, color: true },
    }),
    prisma.group.groupBy({ by: ["categoryId"], where: { status: "APPROVED" }, _count: { _all: true } }),
  ]);
  const n = new Map(counts.map((c) => [c.categoryId, c._count._all]));
  return cats.map((c) => ({ ...c, groupCount: n.get(c.id) ?? 0 }));
}

export async function groupCategoryIdForSlug(slug: string | null | undefined): Promise<string | null> {
  if (!slug) return null;
  const row = await prisma.groupCategory.findUnique({ where: { slug }, select: { id: true } });
  return row?.id ?? null;
}

async function isSelectableCategory(id: string | null | undefined): Promise<boolean> {
  if (!id) return false;
  return !!(await prisma.groupCategory.findFirst({ where: { id, isActive: true }, select: { id: true } }));
}

/* ── reading ─────────────────────────────────────────────────── */

export async function listGroups(
  opts: { viewerId?: string | null; categoryId?: string | null; q?: string | null; take?: number; page?: number } = {},
): Promise<GroupCard[]> {
  const take = Math.min(60, Math.max(1, opts.take ?? 30));
  const q = opts.q?.trim().slice(0, 80);
  const rows = await prisma.group.findMany({
    where: {
      status: "APPROVED",
      ...(opts.categoryId ? { categoryId: opts.categoryId } : {}),
      ...(q ? { OR: [{ name: { contains: q } }, { tagline: { contains: q } }] } : {}),
    },
    // Biggest first: a group's numbers are what it offers a petition.
    // Ties newest first, so a new group is not stuck under old ones.
    orderBy: [{ memberCount: "desc" }, { createdAt: "desc" }],
    skip: (Math.max(1, opts.page ?? 1) - 1) * take,
    take,
    select: CARD_SELECT,
  });
  return toCards(rows, opts.viewerId);
}

/** Groups the member belongs to (any state, so their pending one shows), newest join first. */
export async function listMyGroups(userId: string, take = 50): Promise<GroupCard[]> {
  const rows = await prisma.groupMember.findMany({
    where: { userId, group: { status: { not: "REMOVED" } } },
    orderBy: { joinedAt: "desc" },
    take,
    select: { group: { select: CARD_SELECT } },
  });
  return toCards(rows.map((r) => r.group), userId);
}

/** When this member may next post a petition into this group. Null = now. */
export async function nextPetitionAt(groupId: string, userId: string): Promise<Date | null> {
  const last = await prisma.groupPetition.findFirst({
    where: { groupId, sharedByUserId: userId },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (!last) return null;
  const next = new Date(last.createdAt.getTime() + COOLDOWN_MS);
  return next.getTime() > Date.now() ? next : null;
}

const MISSION_SELECT = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  coverUrl: true,
  supporterCount: true,
  publishedAt: true,
  startsAt: true,
  endsAt: true,
  submitterNameSnapshot: true,
  meetingPlace: true,
  respondersNeeded: true,
  responderCount: true,
  category: { select: CATEGORY_SELECT },
} as const;

type MissionRow = Prisma.CampaignGetPayload<{ select: typeof MISSION_SELECT }>;

function toMission(m: MissionRow) {
  return {
    id: m.id,
    slug: m.slug,
    title: m.title,
    summary: m.summary,
    coverUrl: m.coverUrl,
    supporterCount: m.supporterCount,
    startedBy: m.submitterNameSnapshot,
    publishedAt: m.publishedAt?.toISOString() ?? null,
    startsAt: m.startsAt?.toISOString() ?? null,
    endsAt: m.endsAt?.toISOString() ?? null,
    meetingPlace: m.meetingPlace,
    respondersNeeded: m.respondersNeeded,
    responderCount: m.responderCount,
    category: m.category,
  };
}

export type GroupMission = ReturnType<typeof toMission>;

export async function getGroupBySlug(slug: string, viewerId?: string | null) {
  const g = await prisma.group.findUnique({
    where: { slug },
    select: { ...CARD_SELECT, about: true, rejectionReason: true, creatorUserId: true, creatorNameSnapshot: true, creatorAvatarSnapshot: true },
  });
  if (!g) return null;
  const isCreator = !!viewerId && g.creatorUserId === viewerId;
  // Rule 1: pending or turned down is visible to its creator and nobody else.
  if (g.status !== "APPROVED" && !(isCreator && (g.status === "PENDING" || g.status === "REJECTED"))) return null;

  const now = new Date();
  const [card] = await toCards([g], viewerId);
  const [current, past, pastCount, shares, petitionCount, openPetitionCount, preview, nextAt] = await Promise.all([
    prisma.campaign.findMany({
      where: { groupId: g.id, ...liveMissionWhere(now) },
      orderBy: [{ publishedAt: "desc" }],
      take: 10,
      select: MISSION_SELECT,
    }),
    prisma.campaign.findMany({
      where: { groupId: g.id, status: "PUBLISHED", endsAt: { lte: now } },
      orderBy: [{ endsAt: "desc" }],
      take: 10,
      select: MISSION_SELECT,
    }),
    prisma.campaign.count({ where: { groupId: g.id, status: "PUBLISHED", endsAt: { lte: now } } }),
    prisma.groupPetition.findMany({
      // Rule 6: backed ones for everyone; the ones still up for a vote for members only.
      where: {
        groupId: g.id,
        removedAt: null,
        petition: { status: { in: ["APPROVED", "CLOSED"] } },
        ...(viewerId && card.myRole ? {} : { endorsedAt: { not: null } }),
      },
      orderBy: [{ endorsedAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }],
      take: 40,
      select: SHARE_SELECT,
    }),
    prisma.groupPetition.count({ where: { groupId: g.id, removedAt: null, endorsedAt: { not: null }, petition: { status: { in: ["APPROVED", "CLOSED"] } } } }),
    // Backed and still collecting: not closed, not past its deadline, goal not reached yet.
    prisma.groupPetition.count({
      where: {
        groupId: g.id,
        removedAt: null,
        endorsedAt: { not: null },
        petition: {
          status: "APPROVED",
          AND: [
            { OR: [{ closesAt: null }, { closesAt: { gt: now } }] },
            { OR: [{ goal: null }, { signatureCount: { lt: prisma.petition.fields.goal } }] },
          ],
        },
      },
    }),
    prisma.groupMember.findMany({
      where: { groupId: g.id, user: { isActive: true, bannedAt: null } },
      orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
      take: 6,
      select: { role: true, user: { select: { id: true, displayName: true, avatarUrl: true } } },
    }),
    viewerId && card.myRole ? nextPetitionAt(g.id, viewerId) : null,
  ]);
  // Rule 5: members get the chat line; the room is created on first need.
  const chat = viewerId && card.myRole && g.status === "APPROVED" ? await chatSummary(g.id, viewerId) : null;

  // The viewer's own missions still in review (or turned down), so starting one doesn't vanish.
  const mineInReview =
    viewerId && card.myRole
      ? await prisma.campaign.findMany({
          where: { groupId: g.id, submittedByUserId: viewerId, status: { in: ["PENDING", "REJECTED"] } },
          orderBy: { createdAt: "desc" },
          take: 5,
          select: { id: true, slug: true, title: true, coverUrl: true, status: true, reviewNote: true, createdAt: true },
        })
      : [];

  const backed = shares.filter((s) => s.endorsedAt).slice(0, 20);
  const voting = shares.filter((s) => !s.endorsedAt);
  const tallies = await tallyVotes(g.id, voting.map((s) => s.petition.id), viewerId);
  const needed = supportNeeded(card.memberCount);

  return {
    ...card,
    about: g.about,
    rejectionReason: isCreator ? g.rejectionReason : null,
    creator: { id: g.creatorUserId, name: g.creatorNameSnapshot, avatar: g.creatorAvatarSnapshot },
    currentMissions: current.map(toMission),
    pastMissions: past.map(toMission),
    pastMissionCount: pastCount,
    /** The viewer's missions in this group waiting for review, or turned down. */
    myMissionsInReview: mineInReview.map((m) => ({
      id: m.id,
      slug: m.slug,
      title: m.title,
      coverUrl: m.coverUrl,
      status: m.status as "PENDING" | "REJECTED",
      reviewNote: m.status === "REJECTED" ? m.reviewNote : null,
      createdAt: m.createdAt.toISOString(),
    })),
    /** Rule 6: petitions the group backs. */
    petitions: backed.map((s) => toSharedPetition(s, viewerId, card.myRole, now)),
    petitionCount,
    /** Of those, the ones still collecting signatures: open, before their deadline, short of their goal. */
    openPetitionCount,
    /** Rule 6, members only: petitions posted and still up for a vote. */
    votes: voting.map((s) => {
      const tally = tallies.get(s.petition.id);
      return {
        ...toSharedPetition(s, viewerId, card.myRole, now),
        support: tally?.support ?? 0,
        against: tally?.against ?? 0,
        needed,
        /** The viewer's vote: true = support, false = not, null = hasn't voted. */
        myVote: tally?.mine ?? null,
      };
    }),
    memberPreview: preview.map((m) => ({ id: m.user.id, name: m.user.displayName, avatar: m.user.avatarUrl, role: m.role })),
    /** Rule 2, for the viewer: null means they can post one now. */
    nextPetitionAt: nextAt?.toISOString() ?? null,
    cooldownDays: PETITION_COOLDOWN_DAYS,
    /** Members only: the group's chat room, unread count and latest message. */
    chat,
  };
}

export type GroupDetail = NonNullable<Awaited<ReturnType<typeof getGroupBySlug>>>;

const SHARE_SELECT = {
  note: true,
  createdAt: true,
  endorsedAt: true,
  sharedByUserId: true,
  sharedByNameSnapshot: true,
  petition: {
    select: { id: true, slug: true, title: true, target: true, coverUrl: true, goal: true, signatureCount: true, status: true, closesAt: true },
  },
} as const;

type ShareRow = Prisma.GroupPetitionGetPayload<{ select: typeof SHARE_SELECT }>;

function toSharedPetition(s: ShareRow, viewerId: string | null | undefined, role: GroupRole | null, now: Date) {
  return {
    id: s.petition.id,
    slug: s.petition.slug,
    title: s.petition.title,
    target: s.petition.target,
    coverUrl: s.petition.coverUrl,
    goal: s.petition.goal,
    signatureCount: s.petition.signatureCount,
    open: s.petition.status === "APPROVED" && (!s.petition.closesAt || s.petition.closesAt > now),
    note: s.note,
    sharedBy: s.sharedByNameSnapshot,
    sharedAt: s.createdAt.toISOString(),
    /** When the group's vote backed it; null while it's up for a vote. */
    endorsedAt: s.endorsedAt?.toISOString() ?? null,
    /** The viewer may take it down: they posted it, or they run the group. */
    canRemove: !!viewerId && (s.sharedByUserId === viewerId || runsGroup(role)),
  };
}

/** Support / against per petition in this group, and the viewer's own vote. */
async function tallyVotes(groupId: string, petitionIds: string[], viewerId?: string | null) {
  const out = new Map<string, { support: number; against: number; mine: boolean | null }>();
  if (petitionIds.length === 0) return out;
  const [counts, mine] = await Promise.all([
    prisma.groupPetitionVote.groupBy({ by: ["petitionId", "support"], where: { groupId, petitionId: { in: petitionIds } }, _count: { _all: true } }),
    viewerId ? prisma.groupPetitionVote.findMany({ where: { groupId, userId: viewerId, petitionId: { in: petitionIds } }, select: { petitionId: true, support: true } }) : [],
  ]);
  for (const id of petitionIds) out.set(id, { support: 0, against: 0, mine: null });
  for (const c of counts) {
    const t = out.get(c.petitionId)!;
    if (c.support) t.support = c._count._all;
    else t.against = c._count._all;
  }
  for (const m of mine) out.get(m.petitionId)!.mine = m.support;
  return out;
}

/** Who can remove whom (rule 7): the owner removes anyone but themselves; a moderator removes plain members. */
function mayRemove(actor: GroupRole | null | undefined, target: GroupRole): boolean {
  if (actor === "OWNER") return target !== "OWNER";
  if (actor === "MODERATOR") return target === "MEMBER";
  return false;
}

export async function listGroupMembers(slug: string, viewerId?: string | null, take = 100) {
  const g = await prisma.group.findUnique({ where: { slug }, select: { id: true, status: true, creatorUserId: true } });
  if (!g || (g.status !== "APPROVED" && g.creatorUserId !== viewerId)) return null;
  const me = viewerId ? await prisma.groupMember.findUnique({ where: { groupId_userId: { groupId: g.id, userId: viewerId } }, select: { role: true } }) : null;
  const manage = runsGroup(me?.role);
  const [rows, removed] = await Promise.all([
    prisma.groupMember.findMany({
      where: { groupId: g.id, user: { isActive: true, bannedAt: null } },
      orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
      take: Math.min(200, take),
      select: { role: true, joinedAt: true, user: { select: { id: true, displayName: true, avatarUrl: true } } },
    }),
    manage
      ? prisma.groupRemovedMember.findMany({ where: { groupId: g.id }, orderBy: { createdAt: "desc" }, take: 100, select: { userId: true, nameSnapshot: true, createdAt: true } })
      : [],
  ]);
  return {
    members: rows.map((r) => ({
      id: r.user.id,
      name: r.user.displayName,
      avatar: r.user.avatarUrl,
      role: r.role,
      joinedAt: r.joinedAt.toISOString(),
      canRemove: r.user.id !== viewerId && mayRemove(me?.role, r.role),
    })),
    /** Owner and moderators only: removed members, who can be let back in. */
    removed: removed.map((r) => ({ id: r.userId, name: r.nameSnapshot, removedAt: r.createdAt.toISOString() })),
    canManage: manage,
  };
}

/* ── the group's chat (rule 5) ─────────────────────────────── */

/** Create the group's room if missing and make its members match the group's. Returns the room's slug. */
export async function ensureGroupRoom(groupId: string): Promise<string | null> {
  const g = await prisma.group.findUnique({
    where: { id: groupId },
    select: { id: true, slug: true, name: true, tagline: true, status: true, countryId: true, category: { select: { emoji: true } } },
  });
  if (!g || g.status !== "APPROVED") return null;

  let room = await prisma.chatRoom.findUnique({ where: { groupId }, select: { id: true, slug: true } });
  if (!room) {
    const base = `group-${g.slug}`.slice(0, 180);
    let slug = base;
    for (let n = 2; await prisma.chatRoom.findUnique({ where: { slug }, select: { id: true } }); n++) slug = `${base}-${n}`;
    try {
      room = await prisma.chatRoom.create({
        data: {
          slug,
          name: g.name,
          description: g.tagline ?? `Chat for members of ${g.name}.`,
          tier: "GROUP",
          countryId: g.countryId,
          groupId: g.id,
          emoji: g.category?.emoji ?? "👥",
          // Members chat as themselves: the group is people who chose to stand together.
          allowAnonymous: false,
        },
        select: { id: true, slug: true },
      });
    } catch (err) {
      // Two first visits at once: the other one created it.
      if ((err as { code?: string }).code !== "P2002") throw err;
      room = await prisma.chatRoom.findUnique({ where: { groupId }, select: { id: true, slug: true } });
      if (!room) return null;
    }
  }
  await syncRoomMembers(g.id, room.id);
  return room.slug;
}

/** Make the room's members exactly the group's (owner and moderators as room moderators). Bans are kept. */
async function syncRoomMembers(groupId: string, roomId: string) {
  const [members, inRoom] = await Promise.all([
    prisma.groupMember.findMany({ where: { groupId }, select: { userId: true, role: true, user: { select: { displayName: true, avatarUrl: true } } } }),
    prisma.chatMembership.findMany({ where: { roomId }, select: { userId: true, status: true, role: true } }),
  ]);
  const want = new Map(members.map((m) => [m.userId, m]));
  const have = new Map(inRoom.map((m) => [m.userId, m]));
  const add = members.filter((m) => !have.has(m.userId));
  const gone = inRoom.filter((m) => !want.has(m.userId) && m.status !== "BANNED").map((m) => m.userId);
  const promote = inRoom.filter((m) => m.status === "ACTIVE" && want.get(m.userId) && want.get(m.userId)!.role !== "MEMBER" && m.role !== "MODERATOR").map((m) => m.userId);
  if (add.length) {
    await prisma.chatMembership.createMany({
      skipDuplicates: true,
      data: add.map((m) => ({
        roomId,
        userId: m.userId,
        userName: m.user.displayName.slice(0, 120),
        userAvatar: m.user.avatarUrl,
        role: m.role === "MEMBER" ? ("MEMBER" as const) : ("MODERATOR" as const),
        status: "ACTIVE" as const,
        firstPostApproved: true,
        lastReadAt: new Date(),
      })),
    });
  }
  if (gone.length) await prisma.chatMembership.deleteMany({ where: { roomId, userId: { in: gone } } });
  if (promote.length) await prisma.chatMembership.updateMany({ where: { roomId, userId: { in: promote } }, data: { role: "MODERATOR" } });
  if (add.length || gone.length) {
    const memberCount = await prisma.chatMembership.count({ where: { roomId, status: "ACTIVE" } });
    await prisma.chatRoom.update({ where: { id: roomId }, data: { memberCount } });
  }
}

/** The group page's chat line, for a member: room, unread count, the latest message. */
async function chatSummary(groupId: string, viewerId: string) {
  const slug = await ensureGroupRoom(groupId);
  if (!slug) return null;
  const room = await prisma.chatRoom.findUnique({ where: { slug }, select: { id: true } });
  if (!room) return null;
  const [mine, last] = await Promise.all([
    prisma.chatMembership.findUnique({ where: { roomId_userId: { roomId: room.id, userId: viewerId } }, select: { lastReadAt: true, status: true } }),
    prisma.chatMessage.findFirst({
      where: { roomId: room.id, status: "PUBLISHED" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { authorNameSnapshot: true, isAnonymous: true, body: true, createdAt: true, attachments: true },
    }),
  ]);
  const unread =
    mine?.status === "ACTIVE" && mine.lastReadAt
      ? await prisma.chatMessage.count({ where: { roomId: room.id, status: "PUBLISHED", createdAt: { gt: mine.lastReadAt }, NOT: { authorId: viewerId } } })
      : 0;
  const mask = await getMasker();
  return {
    slug,
    unread,
    last: last
      ? {
          authorName: last.isAnonymous ? "Anonymous member" : last.authorNameSnapshot,
          // Empty when it was only a photo or a shared card; the app says so.
          /** A petition put to the vote (rule 6): the app says so when there's no note. */
          vote: Array.isArray(last.attachments) && last.attachments.some((x) => !!x && typeof x === "object" && "vote" in x),
          /** A mission that just went live: the app says so when there's no text. */
          mission: Array.isArray(last.attachments) && last.attachments.some((x) => !!x && typeof x === "object" && "mission" in x),
          body: mask(last.body).replace(/(?:https?:\/\/\S+)?\/(?:petitions|campaigns)\/[a-z0-9-]+\S*/gi, "").replace(/\s{2,}/g, " ").trim().slice(0, 140),
          createdAt: last.createdAt.toISOString(),
        }
      : null,
  };
}

/* ── creating ────────────────────────────────────────────────── */

export interface GroupInput {
  name: string;
  tagline?: string | null;
  about: string;
  categoryId?: string | null;
  countryId?: string | null;
  coverUrl?: string | null;
}

export type CreateGroupResult = { ok: true; slug: string } | { ok: false; error: "NAME" | "ABOUT" | "CATEGORY" | "TOO_MANY" };

const RESERVED = new Set(["mine", "categories", "new", "postable", "category"]);

async function uniqueSlug(base: string): Promise<string> {
  const base0 = slugify(base) || "group";
  // These are routes beside /api/user/groups/[slug] and /groups/[slug].
  const root = RESERVED.has(base0) ? `${base0}-group` : base0;
  let candidate = root;
  let n = 1;
  while (await prisma.group.findUnique({ where: { slug: candidate }, select: { id: true } })) candidate = `${root}-${++n}`;
  return candidate;
}

/** Waiting for review at once, per member. A queue of ten is somebody testing the form, or spam. */
const MAX_PENDING = 3;

/** Anyone creates one. It lands PENDING (rule 1), with the creator as its owner. */
export async function createGroup(raw: GroupInput, user: { id: string; displayName: string; avatarUrl?: string | null }): Promise<CreateGroupResult> {
  const input = await maskFields(
    { name: raw.name ?? "", tagline: raw.tagline ?? "", about: raw.about ?? "" },
    GROUP_TEXT,
  );
  const name = input.name.trim().replace(/\s+/g, " ").slice(0, MAX_NAME);
  const tagline = input.tagline.trim().slice(0, MAX_TAGLINE) || null;
  const about = input.about.trim().slice(0, MAX_ABOUT);
  if (name.length < 3) return { ok: false, error: "NAME" };
  if (about.length < 30) return { ok: false, error: "ABOUT" };
  if (!(await isSelectableCategory(raw.categoryId))) return { ok: false, error: "CATEGORY" };
  const pending = await prisma.group.count({ where: { creatorUserId: user.id, status: "PENDING" } });
  if (pending >= MAX_PENDING) return { ok: false, error: "TOO_MANY" };

  const slug = await uniqueSlug(name);
  const group = await prisma.group.create({
    data: {
      slug,
      name,
      tagline,
      about,
      categoryId: raw.categoryId as string,
      countryId: raw.countryId?.trim() || null,
      // Only a picture uploaded here; a link to another site is dropped.
      coverUrl: isOwnUpload(raw.coverUrl?.trim(), await getUploadBase()) ? raw.coverUrl!.trim() : null,
      creatorUserId: user.id,
      creatorNameSnapshot: user.displayName.slice(0, 120),
      creatorAvatarSnapshot: user.avatarUrl ?? null,
      memberCount: 1,
      members: { create: { userId: user.id, role: "OWNER" } },
    },
    select: { slug: true, name: true },
  });

  // Only the admins who can act on it (Admin → Groups).
  await createForAdminsAllowed("community.groups", {
    type: "GROUP_PENDING",
    title: "A group is waiting for review",
    message: `${user.displayName} created “${group.name}”.`,
    actionUrl: "/admin/groups?status=PENDING",
  });
  return { ok: true, slug: group.slug };
}

/* ── joining ─────────────────────────────────────────────────── */

async function recountMembers(groupId: string): Promise<number> {
  const memberCount = await prisma.groupMember.count({ where: { groupId } });
  await prisma.group.update({ where: { id: groupId }, data: { memberCount } });
  return memberCount;
}

/** Join or leave. `want`: in or out, as asked (a double tap changes nothing). */
export async function setMembership(slug: string, userId: string, want: boolean): Promise<{ member: boolean; memberCount: number }> {
  const g = await prisma.group.findUnique({ where: { slug }, select: { id: true, status: true } });
  if (!g || g.status !== "APPROVED") throw new Error("This group isn't open to join.");
  const key = { groupId_userId: { groupId: g.id, userId } };
  const existing = await prisma.groupMember.findUnique({ where: key, select: { role: true } });

  if (want && !existing) {
    const removed = await prisma.groupRemovedMember.findUnique({ where: key, select: { userId: true } });
    if (removed) throw new Error("You were removed from this group, so you can't join it again.");
    await prisma.groupMember.create({ data: { groupId: g.id, userId } }).catch((err) => {
      if ((err as { code?: string }).code !== "P2002") throw err;
    });
  } else if (!want && existing) {
    // The group would be left with nobody able to run it.
    if (existing.role === "OWNER") throw new Error("You created this group, so you can't leave it.");
    await prisma.$transaction([
      prisma.groupMember.deleteMany({ where: { groupId: g.id, userId } }),
      // Rule 6: only members vote.
      prisma.groupPetitionVote.deleteMany({ where: { groupId: g.id, userId } }),
    ]);
  }
  const memberCount = await recountMembers(g.id);
  await ensureGroupRoom(g.id);
  // Fewer members, fewer votes needed: something may now be backed.
  if (!want && existing) await reviewSupport(g.id);
  return { member: want, memberCount };
}

export type RemoveMemberResult = { ok: true; petitionsRemoved: number } | { ok: false; error: "NOT_FOUND" | "FORBIDDEN" | "NOT_MEMBER" };

/** Rule 7: the owner or a moderator removes a member, with every petition that member posted. */
export async function removeMember(slug: string, targetUserId: string, actorId: string): Promise<RemoveMemberResult> {
  const g = await prisma.group.findUnique({ where: { slug }, select: { id: true, status: true } });
  if (!g || g.status !== "APPROVED") return { ok: false, error: "NOT_FOUND" };
  const [actor, target] = await Promise.all([
    prisma.groupMember.findUnique({ where: { groupId_userId: { groupId: g.id, userId: actorId } }, select: { role: true } }),
    prisma.groupMember.findUnique({ where: { groupId_userId: { groupId: g.id, userId: targetUserId } }, select: { role: true, user: { select: { displayName: true } } } }),
  ]);
  if (!target) return { ok: false, error: "NOT_MEMBER" };
  if (actorId === targetUserId || !mayRemove(actor?.role, target.role)) return { ok: false, error: "FORBIDDEN" };

  const now = new Date();
  const [, , taken] = await prisma.$transaction([
    prisma.groupMember.deleteMany({ where: { groupId: g.id, userId: targetUserId } }),
    prisma.groupPetitionVote.deleteMany({ where: { groupId: g.id, userId: targetUserId } }),
    // Kept, not deleted, like any removed post (rule 2), but gone from the group and from "Supported by".
    prisma.groupPetition.updateMany({ where: { groupId: g.id, sharedByUserId: targetUserId, removedAt: null }, data: { removedAt: now, removedById: actorId } }),
    // Rule 7: their responses to the group's missions, except as a verified responder.
    prisma.missionResponse.deleteMany({ where: { userId: targetUserId, verified: false, campaign: { groupId: g.id } } }),
    prisma.groupRemovedMember.upsert({
      where: { groupId_userId: { groupId: g.id, userId: targetUserId } },
      create: { groupId: g.id, userId: targetUserId, nameSnapshot: target.user.displayName.slice(0, 120), removedById: actorId },
      update: { removedById: actorId, createdAt: now },
    }),
  ]);
  await recountMembers(g.id);
  await ensureGroupRoom(g.id);
  await reviewSupport(g.id);
  const missions = await prisma.campaign.findMany({ where: { groupId: g.id }, select: { id: true } });
  for (const m of missions) await recountResponders(m.id);
  return { ok: true, petitionsRemoved: taken.count };
}

/** Let a removed member join again. Their petitions stay out; they can post new ones. */
export async function restoreMember(slug: string, targetUserId: string, actorId: string): Promise<boolean> {
  const g = await prisma.group.findUnique({ where: { slug }, select: { id: true } });
  if (!g) return false;
  const actor = await prisma.groupMember.findUnique({ where: { groupId_userId: { groupId: g.id, userId: actorId } }, select: { role: true } });
  if (!runsGroup(actor?.role)) return false;
  const res = await prisma.groupRemovedMember.deleteMany({ where: { groupId: g.id, userId: targetUserId } });
  return res.count > 0;
}

/* ── petitions in a group ────────────────────────────────────── */

export type SharePetitionResult =
  | { ok: true }
  | { ok: false; error: "NOT_FOUND" | "NOT_MEMBER" | "PETITION" | "ALREADY" | "COOLDOWN"; nextAt?: string };

/** A member posts a live petition into the group (rules 2 and 3). */
export async function sharePetition(opts: {
  slug: string;
  petitionSlug: string;
  user: { id: string; displayName: string };
  note?: string | null;
}): Promise<SharePetitionResult> {
  const g = await prisma.group.findUnique({ where: { slug: opts.slug }, select: { id: true, name: true, slug: true, status: true } });
  if (!g || g.status !== "APPROVED") return { ok: false, error: "NOT_FOUND" };
  const member = await prisma.groupMember.findUnique({ where: { groupId_userId: { groupId: g.id, userId: opts.user.id } }, select: { role: true } });
  if (!member) return { ok: false, error: "NOT_MEMBER" };

  const p = await prisma.petition.findUnique({
    where: { slug: opts.petitionSlug },
    select: { id: true, title: true, slug: true, status: true, closesAt: true, creatorUserId: true },
  });
  if (!p || p.status !== "APPROVED" || (p.closesAt && p.closesAt.getTime() <= Date.now())) return { ok: false, error: "PETITION" };

  const already = await prisma.groupPetition.findUnique({ where: { groupId_petitionId: { groupId: g.id, petitionId: p.id } }, select: { removedAt: true } });
  if (already) return { ok: false, error: "ALREADY" };

  const nextAt = await nextPetitionAt(g.id, opts.user.id);
  if (nextAt) return { ok: false, error: "COOLDOWN", nextAt: nextAt.toISOString() };

  const { note } = await maskFields({ note: (opts.note ?? "").trim().slice(0, MAX_NOTE) }, ["note"]);
  try {
    await prisma.$transaction([
      prisma.groupPetition.create({
        data: {
          groupId: g.id,
          petitionId: p.id,
          sharedByUserId: opts.user.id,
          sharedByNameSnapshot: opts.user.displayName.slice(0, 120),
          note: note || null,
        },
      }),
      // Rule 6: the poster supports it, so the vote starts at one.
      prisma.groupPetitionVote.create({ data: { groupId: g.id, petitionId: p.id, userId: opts.user.id, support: true } }),
    ]);
  } catch (err) {
    if ((err as { code?: string }).code === "P2002") return { ok: false, error: "ALREADY" };
    throw err;
  }

  // Tell the petition's author their cause is up for a group's support.
  if (p.creatorUserId && p.creatorUserId !== opts.user.id) {
    await createUserNotification({
      userId: p.creatorUserId,
      type: "GROUP_UPDATE",
      title: `Your petition was posted in ${g.name}`,
      body: `Its members are voting on whether to support “${p.title}”.`,
      actionUrl: `/petitions/${p.slug}`,
    });
  }
  // Tell the members: a message in the group's chat, as the poster, with the vote's card.
  await announceVote(g.id, opts.user.id, p.id, note || "").catch((err) => console.error("[groups] vote message failed", err));
  // A group of one or two backs it straight away.
  await reviewSupport(g.id);
  return { ok: true };
}

/* ── responding to a mission (rule 8) ───────────────────────── */

async function recountResponders(campaignId: string): Promise<number> {
  const responderCount = await prisma.missionResponse.count({ where: { campaignId } });
  await prisma.campaign.update({ where: { id: campaignId }, data: { responderCount } });
  return responderCount;
}

export type MissionBlock = "SIGN_IN" | "OWN" | "NOT_LIVE" | "ENDED" | "FULL" | "NOT_ELIGIBLE";

/** Why this member can't respond (rule 8), or null when they can. Someone already responding is never blocked: they can withdraw. */
async function responseBlock(
  c: { id: string; status: string; endsAt: Date | null; respondersNeeded: number | null; responderCount: number; submittedByUserId: string | null; group: { id: string; status: string } | null },
  userId: string | null,
): Promise<{ block: MissionBlock | null; member: boolean; verified: boolean; responding: boolean }> {
  if (!userId) return { block: "SIGN_IN", member: false, verified: false, responding: false };
  const [member, verified, mine] = await Promise.all([
    c.group ? prisma.groupMember.findUnique({ where: { groupId_userId: { groupId: c.group.id, userId } }, select: { role: true } }) : null,
    isVerified(userId, "RESPONDER"),
    prisma.missionResponse.findUnique({ where: { campaignId_userId: { campaignId: c.id, userId } }, select: { userId: true } }),
  ]);
  const state = { member: !!member, verified, responding: !!mine };
  if (mine) return { block: null, ...state };
  if (c.submittedByUserId === userId) return { block: "OWN", ...state };
  if (c.status !== "PUBLISHED" || c.group?.status !== "APPROVED") return { block: "NOT_LIVE", ...state };
  if (c.endsAt && c.endsAt.getTime() <= Date.now()) return { block: "ENDED", ...state };
  if (c.respondersNeeded != null && c.responderCount >= c.respondersNeeded) return { block: "FULL", ...state };
  if (!member && !verified) return { block: "NOT_ELIGIBLE", ...state };
  return { block: null, ...state };
}

const MISSION_CHECK_SELECT = {
  id: true,
  slug: true,
  title: true,
  status: true,
  endsAt: true,
  respondersNeeded: true,
  responderCount: true,
  submittedByUserId: true,
  group: { select: { id: true, status: true, name: true } },
} as const;

/** The mission part of a campaign's page: when, where, who's coming, and whether the viewer can respond. */
export async function missionInfo(campaignId: string, viewerId: string | null) {
  const c = await prisma.campaign.findUnique({ where: { id: campaignId }, select: { ...MISSION_CHECK_SELECT, startsAt: true, meetingPlace: true } });
  if (!c?.group) return null;
  const state = await responseBlock(c, viewerId);
  // Rule 8: names for the organiser, the group's members and the responders.
  const seesNames = !!viewerId && (c.submittedByUserId === viewerId || state.member || state.responding);
  const responders = seesNames
    ? await prisma.missionResponse.findMany({
        where: { campaignId: c.id },
        orderBy: { createdAt: "asc" },
        take: 200,
        select: { verified: true, createdAt: true, user: { select: { id: true, displayName: true, avatarUrl: true } } },
      })
    : [];
  // How many came as verified responders (everyone else is a group member). A count, so no names.
  const verifiedCount = c.responderCount ? await prisma.missionResponse.count({ where: { campaignId: c.id, verified: true } }) : 0;
  return {
    startsAt: c.startsAt?.toISOString() ?? null,
    endsAt: c.endsAt?.toISOString() ?? null,
    meetingPlace: c.meetingPlace,
    respondersNeeded: c.respondersNeeded,
    responderCount: c.responderCount,
    /** Of those, how many responded as verified responders. */
    verifiedCount,
    /** The viewer is coming. */
    responding: state.responding,
    /** The viewer runs it (started it). */
    isOrganiser: !!viewerId && c.submittedByUserId === viewerId,
    /** Null when the viewer can respond; otherwise why not. */
    block: state.block,
    /** The viewer holds a RESPONDER verification. */
    verifiedResponder: state.verified,
    responders: responders.map((r) => ({ id: r.user.id, name: r.user.displayName, avatar: r.user.avatarUrl, verified: r.verified, respondedAt: r.createdAt.toISOString() })),
  };
}

export type RespondResult = { ok: true; responding: boolean; responderCount: number } | { ok: false; error: MissionBlock | "NOT_FOUND" };

/** Rule 8: say you're coming to help, or take it back. */
export async function respondToMission(slug: string, userId: string, want: boolean): Promise<RespondResult> {
  const c = await prisma.campaign.findUnique({ where: { slug }, select: MISSION_CHECK_SELECT });
  if (!c?.group) return { ok: false, error: "NOT_FOUND" };
  const key = { campaignId_userId: { campaignId: c.id, userId } };

  if (!want) {
    await prisma.missionResponse.deleteMany({ where: { campaignId: c.id, userId } });
    return { ok: true, responding: false, responderCount: await recountResponders(c.id) };
  }

  const state = await responseBlock(c, userId);
  if (state.responding) return { ok: true, responding: true, responderCount: c.responderCount };
  if (state.block) return { ok: false, error: state.block };

  try {
    await prisma.missionResponse.create({ data: { campaignId: c.id, userId, verified: state.verified } });
  } catch (err) {
    if ((err as { code?: string }).code !== "P2002") throw err;
  }
  const count = await recountResponders(c.id);
  // Two people taking the last spot at once: the later one steps back.
  if (c.respondersNeeded != null && count > c.respondersNeeded) {
    await prisma.missionResponse.delete({ where: key });
    return { ok: false, error: "FULL" };
  }

  if (c.submittedByUserId && c.submittedByUserId !== userId) {
    const who = await prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } });
    const of = c.respondersNeeded != null ? ` (${count} of ${c.respondersNeeded})` : "";
    await createUserNotification({
      userId: c.submittedByUserId,
      type: "GROUP_UPDATE",
      title: c.respondersNeeded != null && count >= c.respondersNeeded ? `All ${c.respondersNeeded} responders are in for “${c.title}”` : `${who?.displayName ?? "Someone"} is coming to help${of}`,
      body: `For your mission “${c.title}” in ${c.group.name}.`,
      actionUrl: `/campaigns/${c.slug}`,
    });
  }
  return { ok: true, responding: true, responderCount: count };
}

/**
 * A group's mission (a campaign started in it) went live: announced in the
 * group's chat by the member who started it, with the mission's card.
 * Called once, at its first approval.
 */
export async function announceMission(campaignId: string) {
  const c = await prisma.campaign.findUnique({ where: { id: campaignId }, select: { id: true, groupId: true, submittedByUserId: true } });
  if (!c?.groupId || !c.submittedByUserId) return;
  const slug = await ensureGroupRoom(c.groupId);
  if (!slug) return;
  const [room, user] = await Promise.all([
    prisma.chatRoom.findUnique({ where: { slug }, select: { id: true, status: true } }),
    prisma.user.findUnique({ where: { id: c.submittedByUserId }, select: { displayName: true, avatarUrl: true } }),
  ]);
  if (!room || room.status !== "ACTIVE" || !user) return;
  await prisma.$transaction([
    prisma.chatMessage.create({
      data: {
        roomId: room.id,
        authorId: c.submittedByUserId,
        authorNameSnapshot: user.displayName,
        authorAvatarSnapshot: user.avatarUrl,
        body: "",
        attachments: [{ ref: "campaign", id: c.id, mission: c.groupId }],
      },
    }),
    prisma.chatRoom.update({ where: { id: room.id }, data: { messageCount: { increment: 1 } } }),
  ]);
}

/**
 * Rule 6: a petition put to the vote is announced in the group's chat by
 * the member who posted it, with their note (if any) and a petition card
 * marked as a vote (the chat shows the vote's live state on it). Written
 * straight to the room: slow mode and first-post review don't apply to it.
 */
async function announceVote(groupId: string, userId: string, petitionId: string, note: string) {
  const slug = await ensureGroupRoom(groupId);
  if (!slug) return;
  const [room, user] = await Promise.all([
    prisma.chatRoom.findUnique({ where: { slug }, select: { id: true, status: true } }),
    prisma.user.findUnique({ where: { id: userId }, select: { displayName: true, avatarUrl: true } }),
  ]);
  if (!room || room.status !== "ACTIVE" || !user) return;
  await prisma.$transaction([
    prisma.chatMessage.create({
      data: {
        roomId: room.id,
        authorId: userId,
        authorNameSnapshot: user.displayName,
        authorAvatarSnapshot: user.avatarUrl,
        body: note,
        attachments: [{ ref: "petition", id: petitionId, vote: groupId }],
      },
    }),
    prisma.chatRoom.update({ where: { id: room.id }, data: { messageCount: { increment: 1 } } }),
    prisma.chatMembership.updateMany({ where: { roomId: room.id, userId }, data: { lastPostAt: new Date() } }),
  ]);
}

export type VoteResult =
  | { ok: true; support: number; against: number; needed: number; endorsed: boolean }
  | { ok: false; error: "NOT_FOUND" | "NOT_MEMBER" | "CLOSED" };

/** Rule 6: a member votes on a petition up for a vote. Changing your mind is fine until the group backs it. */
export async function voteOnPetition(slug: string, petitionId: string, userId: string, support: boolean): Promise<VoteResult> {
  const g = await prisma.group.findUnique({ where: { slug }, select: { id: true, status: true, memberCount: true } });
  if (!g || g.status !== "APPROVED") return { ok: false, error: "NOT_FOUND" };
  const [member, share] = await Promise.all([
    prisma.groupMember.findUnique({ where: { groupId_userId: { groupId: g.id, userId } }, select: { role: true } }),
    prisma.groupPetition.findUnique({ where: { groupId_petitionId: { groupId: g.id, petitionId } }, select: { removedAt: true, endorsedAt: true } }),
  ]);
  if (!member) return { ok: false, error: "NOT_MEMBER" };
  if (!share || share.removedAt) return { ok: false, error: "NOT_FOUND" };
  if (share.endorsedAt) return { ok: false, error: "CLOSED" };

  await prisma.groupPetitionVote.upsert({
    where: { groupId_petitionId_userId: { groupId: g.id, petitionId, userId } },
    create: { groupId: g.id, petitionId, userId, support },
    update: { support },
  });
  const backed = await reviewSupport(g.id, [petitionId]);
  const tally = (await tallyVotes(g.id, [petitionId])).get(petitionId)!;
  return { ok: true, support: tally.support, against: tally.against, needed: supportNeeded(g.memberCount), endorsed: backed.has(petitionId) };
}

/**
 * Rule 6: back every petition up for a vote that now has two thirds of the
 * members supporting it, and tell its author and its poster. Returns the
 * ids it backed. Safe to call any time.
 */
async function reviewSupport(groupId: string, only?: string[]): Promise<Set<string>> {
  const g = await prisma.group.findUnique({ where: { id: groupId }, select: { slug: true, name: true, memberCount: true } });
  const done = new Set<string>();
  if (!g) return done;
  const open = await prisma.groupPetition.findMany({
    where: { groupId, removedAt: null, endorsedAt: null, ...(only ? { petitionId: { in: only } } : {}) },
    select: { petitionId: true, sharedByUserId: true, petition: { select: { slug: true, title: true, creatorUserId: true } } },
  });
  if (open.length === 0) return done;
  const tallies = await tallyVotes(groupId, open.map((o) => o.petitionId));
  const needed = supportNeeded(g.memberCount);
  for (const o of open) {
    if ((tallies.get(o.petitionId)?.support ?? 0) < needed) continue;
    // Only the first caller to flip it sends the notifications.
    const res = await prisma.groupPetition.updateMany({ where: { groupId, petitionId: o.petitionId, endorsedAt: null }, data: { endorsedAt: new Date() } });
    if (res.count === 0) continue;
    done.add(o.petitionId);
    const tell = new Set([o.petition.creatorUserId, o.sharedByUserId].filter((x): x is string => !!x));
    for (const userId of tell) {
      await createUserNotification({
        userId,
        type: "GROUP_UPDATE",
        title: `${g.name} now supports this petition`,
        body: `Two thirds of the group voted to back “${o.petition.title}”.`,
        actionUrl: `/petitions/${o.petition.slug}`,
      });
    }
  }
  return done;
}

/**
 * Petitions a member can post into this group: their own live ones first,
 * then other live petitions (search by title). Leaves out any already in the
 * group, removed ones included. `selected` puts one petition first, for
 * "Ask a group" on a petition's page.
 */
export async function petitionChoices(opts: { slug: string; userId: string; q?: string | null; selected?: string | null }) {
  const g = await prisma.group.findUnique({ where: { slug: opts.slug }, select: { id: true, status: true } });
  if (!g || g.status !== "APPROVED") return null;
  const q = (opts.q ?? "").trim().slice(0, 80);
  const now = new Date();
  const live: Prisma.PetitionWhereInput = {
    status: "APPROVED",
    OR: [{ closesAt: null }, { closesAt: { gt: now } }],
    groupShares: { none: { groupId: g.id } },
    ...(q ? { title: { contains: q } } : {}),
  };
  const select = { id: true, slug: true, title: true, target: true, coverUrl: true, goal: true, signatureCount: true, creatorUserId: true } as const;
  const [mine, others, picked, nextAt] = await Promise.all([
    prisma.petition.findMany({ where: { ...live, creatorUserId: opts.userId }, orderBy: { createdAt: "desc" }, take: 10, select }),
    prisma.petition.findMany({ where: { ...live, NOT: { creatorUserId: opts.userId } }, orderBy: q ? { signatureCount: "desc" } : { createdAt: "desc" }, take: 20, select }),
    opts.selected ? prisma.petition.findFirst({ where: { ...live, slug: opts.selected, title: undefined }, select }) : null,
    nextPetitionAt(g.id, opts.userId),
  ]);
  const card = (p: (typeof mine)[number]) => ({
    id: p.id,
    slug: p.slug,
    title: p.title,
    target: p.target,
    coverUrl: p.coverUrl,
    goal: p.goal,
    signatureCount: p.signatureCount,
    mine: p.creatorUserId === opts.userId,
  });
  return {
    selected: picked ? card(picked) : null,
    mine: mine.map(card),
    others: others.map(card),
    nextPetitionAt: nextAt?.toISOString() ?? null,
    cooldownDays: PETITION_COOLDOWN_DAYS,
  };
}

/** Take a petition out of the group: whoever posted it, or the group's owner or moderators. */
export async function removeGroupPetition(slug: string, petitionId: string, userId: string): Promise<boolean> {
  const g = await prisma.group.findUnique({ where: { slug }, select: { id: true } });
  if (!g) return false;
  const [row, member] = await Promise.all([
    prisma.groupPetition.findUnique({ where: { groupId_petitionId: { groupId: g.id, petitionId } }, select: { sharedByUserId: true, removedAt: true } }),
    prisma.groupMember.findUnique({ where: { groupId_userId: { groupId: g.id, userId } }, select: { role: true } }),
  ]);
  if (!row || row.removedAt) return false;
  const runs = member?.role === "OWNER" || member?.role === "MODERATOR";
  if (row.sharedByUserId !== userId && !runs) return false;
  // Kept, not deleted: rule 2 counts it.
  await prisma.groupPetition.update({
    where: { groupId_petitionId: { groupId: g.id, petitionId } },
    data: { removedAt: new Date(), removedById: userId },
  });
  return true;
}

/** "Supported by these groups", for a petition's page. Biggest first. */
export async function groupsForPetition(petitionId: string, take = 10) {
  // Rule 6: only groups whose vote backed it.
  const where = { petitionId, removedAt: null, endorsedAt: { not: null }, group: { status: "APPROVED" as const } };
  const [rows, total] = await Promise.all([
    prisma.groupPetition.findMany({
      where,
      orderBy: { group: { memberCount: "desc" } },
      take,
      select: { createdAt: true, endorsedAt: true, group: { select: { slug: true, name: true, coverUrl: true, memberCount: true, category: { select: CATEGORY_SELECT } } } },
    }),
    prisma.groupPetition.count({ where }),
  ]);
  return {
    total,
    groups: rows.map((r) => ({ ...r.group, sharedAt: r.createdAt.toISOString(), backedAt: (r.endorsedAt ?? r.createdAt).toISOString() })),
  };
}

/** Approved groups the member belongs to, for "Post to a group" on a petition. */
export async function groupsToPostInto(userId: string, petitionId?: string | null) {
  const rows = await prisma.groupMember.findMany({
    where: { userId, group: { status: "APPROVED" } },
    orderBy: { joinedAt: "desc" },
    select: { group: { select: { id: true, slug: true, name: true, coverUrl: true, memberCount: true } } },
  });
  const ids = rows.map((r) => r.group.id);
  const [already, latest] = await Promise.all([
    petitionId
      ? prisma.groupPetition.findMany({ where: { petitionId, groupId: { in: ids } }, select: { groupId: true } })
      : [],
    prisma.groupPetition.groupBy({
      by: ["groupId"],
      where: { sharedByUserId: userId, groupId: { in: ids } },
      _max: { createdAt: true },
    }),
  ]);
  const posted = new Set(already.map((a) => a.groupId));
  const last = new Map(latest.map((l) => [l.groupId, l._max.createdAt]));
  return rows.map(({ group: g }) => {
    const at = last.get(g.id);
    const next = at ? new Date(at.getTime() + COOLDOWN_MS) : null;
    return {
      slug: g.slug,
      name: g.name,
      coverUrl: g.coverUrl,
      memberCount: g.memberCount,
      alreadyPosted: posted.has(g.id),
      nextPetitionAt: next && next.getTime() > Date.now() ? next.toISOString() : null,
    };
  });
}
