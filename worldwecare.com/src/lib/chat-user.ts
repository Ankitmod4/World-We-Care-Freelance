/**
 * User-side chatroom operations.
 *
 * Tier rules (see plan.docx and the CHATROOMS note in schema.prisma):
 *   PUBLIC  — anyone signed-in can read + post (membership auto-created).
 *   SUPPORT — join (instantly) to read; first message held PENDING
 *             until a moderator approves.
 *   CRISIS  — "trained responders only" and
 *   CAVALRY — "verified members": both are gated. A CRISIS join
 *             request waits in membership status PENDING until a room
 *             moderator or an admin approves it. CAVALRY admits
 *             verified first responders and rescue organisations
 *             straight away and refuses everyone else. The first
 *             message is held in both (the most conservative reading
 *             of the comments — both gates apply).
 *   Moderators are exempt from the first-post hold, and a member who
 *   already has a PUBLISHED message in the room counts as approved
 *   (memberships created before the hold existed).
 *
 * Also powers: reactions, replies, edit-own, report-a-message, slow
 * mode, a member roster, and per-room moderator actions (pin / remove
 * / approve) for members whose role is MODERATOR.
 */

import { isCavalryVerified } from "./broadcast-rules";
import { verifiedKinds } from "./verifications";
import type { ChatTier, Prisma, ReportReason } from "@prisma/client";
import { prisma } from "./db";
import { createForAllAdmins } from "./admin-notifications";
import { createManyUserNotifications, createUserNotification } from "./notifications";
import { getMasker, type Masker } from "./banned-words";
import { encodeCursor, newerThan, olderThan, parseCursor } from "./cursor";
import { AUTHOR_DELETED, keepOriginalWords } from "./evidence";
import { rateLimit } from "./rate-limit";
import { supportNeeded } from "./groups";
import { isOwnUpload } from "./local-path";
import { getUploadBase } from "./settings";

export const CHAT_BODY_MAX = 2000;

/** Tiers where joining creates a PENDING membership that a moderator/admin approves. */
export function joinNeedsApproval(tier: ChatTier): boolean {
  return tier === "CRISIS" || tier === "CAVALRY";
}

/** Tiers where a member's first message is held PENDING for a moderator. */
export function firstPostHeld(tier: ChatTier): boolean {
  // A group's members already chose to join it; their chat isn't held.
  return tier !== "PUBLIC" && tier !== "GROUP";
}

/**
 * Has this member cleared the first-post hold in this room?
 * True when flagged, or when they already have a PUBLISHED message here
 * (memberships created before the hold existed never got the flag).
 */
async function firstPostCleared(roomId: string, userId: string, flagged: boolean): Promise<boolean> {
  if (flagged) return true;
  const prior = await prisma.chatMessage.findFirst({
    where: { roomId, authorId: userId, status: "PUBLISHED" },
    select: { id: true },
  });
  return !!prior;
}

async function roomModeratorIds(roomId: string): Promise<string[]> {
  const mods = await prisma.chatMembership.findMany({
    where: { roomId, role: "MODERATOR", status: "ACTIVE" },
    select: { userId: true },
  });
  return mods.map((m) => m.userId);
}

/** Curated reaction set — kept small + supportive for this platform. */
export const REACTION_EMOJIS = ["❤️", "🙏", "🫂", "👍", "🎉", "😢"];

export interface ChatReactionDto {
  emoji: string;
  count: number;
  mine: boolean;
}
export interface ChatReplyPreview {
  id: string;
  authorName: string;
  body: string;
}
export interface ChatMessageDto {
  id: string;
  authorId: string | null;
  authorName: string;
  authorAvatar: string | null;
  body: string;
  isAnonymous: boolean;
  isPinned: boolean;
  isOwn: boolean;
  pending: boolean;
  edited: boolean;
  createdAt: string;
  replyTo: ChatReplyPreview | null;
  reactions: ChatReactionDto[];
  attachments: Array<{ url: string; alt?: string | null }>;
  /** Petitions and campaigns (a group's missions included) shared in the message, as cards. */
  refs: ChatRefDto[];
}

/* ── shared petitions / campaigns ("refs") ─────────────────────
 * Stored in the same `attachments` JSON as photos, as { ref, id }
 * items without a `url`, so older readers (which keep only items
 * with a url) simply skip them. Resolved at READ time: a petition
 * that is pending or deleted, or a campaign that is not published,
 * just drops out of the message instead of leaking through chat.
 *
 * A petition posted into a group for its members' vote is announced in
 * the group's chat with { ref: "petition", id, vote: <groupId> }: its
 * card then carries the vote's live state (lib/groups.ts, rule 6).
 */
export type ChatRefKind = "petition" | "campaign";
export interface ChatRefDto {
  kind: ChatRefKind;
  id: string;
  slug: string;
  title: string;
  coverUrl: string | null;
  /** Petition still taking signatures / campaign not past its end date. */
  open: boolean;
  signatureCount: number | null;
  goal: number | null;
  supporterCount: number | null;
  /** For a campaign started in a group (a mission): the group's name. */
  groupName: string | null;
  /** A petition posted for a group's vote: where the vote stands now. */
  vote?: ChatRefVote | null;
  /** A group's mission: when it starts and how many responders it has / asks for. */
  mission?: { startsAt: string | null; responderCount: number; respondersNeeded: number | null } | null;
}
export interface ChatRefVote {
  groupSlug: string;
  /** OPEN = members are voting; BACKED = two thirds supported it; REMOVED = taken out of the group. */
  status: "OPEN" | "BACKED" | "REMOVED";
  support: number;
  needed: number;
}
const MAX_REFS = 3;

export function parseRefIds(raw: unknown): Array<{ kind: ChatRefKind; id: string; vote?: string }> {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((i) => {
    const r = i as { ref?: unknown; id?: unknown; vote?: unknown } | null;
    if (!r || (r.ref !== "petition" && r.ref !== "campaign") || typeof r.id !== "string") return [];
    return [{ kind: r.ref, id: r.id, ...(r.ref === "petition" && typeof r.vote === "string" ? { vote: r.vote } : {}) }];
  });
}

/** Live state of group votes announced in chat, keyed "groupId:petitionId". */
async function voteStates(pairs: Array<{ groupId: string; petitionId: string }>): Promise<Map<string, ChatRefVote>> {
  const out = new Map<string, ChatRefVote>();
  if (!pairs.length) return out;
  const where = { OR: pairs.map((p) => ({ groupId: p.groupId, petitionId: p.petitionId })) };
  const [shares, counts] = await Promise.all([
    prisma.groupPetition.findMany({ where, select: { groupId: true, petitionId: true, endorsedAt: true, removedAt: true, group: { select: { slug: true, memberCount: true } } } }),
    prisma.groupPetitionVote.groupBy({ by: ["groupId", "petitionId"], where: { ...where, support: true }, _count: { _all: true } }),
  ]);
  const support = new Map(counts.map((c) => [`${c.groupId}:${c.petitionId}`, c._count._all]));
  for (const s of shares) {
    const key = `${s.groupId}:${s.petitionId}`;
    out.set(key, {
      groupSlug: s.group.slug,
      status: s.removedAt ? "REMOVED" : s.endorsedAt ? "BACKED" : "OPEN",
      support: support.get(key) ?? 0,
      needed: supportNeeded(s.group.memberCount),
    });
  }
  return out;
}

const PETITION_REF_SELECT = { id: true, slug: true, title: true, coverUrl: true, status: true, closesAt: true, signatureCount: true, goal: true } as const;
const CAMPAIGN_REF_SELECT = {
  id: true, slug: true, title: true, coverUrl: true, endsAt: true, supporterCount: true, group: { select: { name: true } },
  startsAt: true, responderCount: true, respondersNeeded: true,
} as const;

function petitionRef(p: Prisma.PetitionGetPayload<{ select: typeof PETITION_REF_SELECT }>): ChatRefDto {
  return {
    kind: "petition", id: p.id, slug: p.slug, title: p.title, coverUrl: p.coverUrl,
    open: p.status === "APPROVED" && (!p.closesAt || p.closesAt.getTime() > Date.now()),
    signatureCount: p.signatureCount, goal: p.goal, supporterCount: null, groupName: null,
  };
}
function campaignRef(c: Prisma.CampaignGetPayload<{ select: typeof CAMPAIGN_REF_SELECT }>): ChatRefDto {
  return {
    kind: "campaign", id: c.id, slug: c.slug, title: c.title, coverUrl: c.coverUrl,
    open: !c.endsAt || c.endsAt.getTime() > Date.now(),
    signatureCount: null, goal: null, supporterCount: c.supporterCount, groupName: c.group?.name ?? null,
    mission: c.group ? { startsAt: c.startsAt?.toISOString() ?? null, responderCount: c.responderCount, respondersNeeded: c.respondersNeeded } : null,
  };
}

/** Fill `refs` on mapped messages from their rows' stored ref ids, in one query per kind. */
async function withRefs(rows: Array<{ id: string; attachments: unknown }>, dtos: ChatMessageDto[]): Promise<ChatMessageDto[]> {
  const want = new Map<string, Array<{ kind: ChatRefKind; id: string; vote?: string }>>();
  for (const r of rows) {
    const refs = parseRefIds(r.attachments);
    if (refs.length) want.set(r.id, refs);
  }
  if (!want.size) return dtos;
  const all = [...want.values()].flat();
  const pIds = [...new Set(all.filter((x) => x.kind === "petition").map((x) => x.id))];
  const cIds = [...new Set(all.filter((x) => x.kind === "campaign").map((x) => x.id))];
  const [ps, cs] = await Promise.all([
    pIds.length ? prisma.petition.findMany({ where: { id: { in: pIds }, status: { in: ["APPROVED", "CLOSED"] } }, select: PETITION_REF_SELECT }) : [],
    cIds.length ? prisma.campaign.findMany({ where: { id: { in: cIds }, status: "PUBLISHED" }, select: CAMPAIGN_REF_SELECT }) : [],
  ]);
  const cards = new Map<string, ChatRefDto>([
    ...ps.map((p) => [`petition:${p.id}`, petitionRef(p)] as const),
    ...cs.map((c) => [`campaign:${c.id}`, campaignRef(c)] as const),
  ]);
  const votes = await voteStates(all.flatMap((x) => (x.vote ? [{ groupId: x.vote, petitionId: x.id }] : [])));
  for (const d of dtos) {
    d.refs = (want.get(d.id) ?? []).flatMap((x) => {
      const card = cards.get(`${x.kind}:${x.id}`);
      if (!card) return [];
      return [x.vote ? { ...card, vote: votes.get(`${x.vote}:${x.id}`) ?? null } : card];
    });
  }
  return dtos;
}

/** Links to petitions or campaigns typed into a message ("…/petitions/keep-the-shelter-open"). */
const REF_LINK = /(?:^|[\s(])(?:https?:\/\/[^\s/]+)?\/(petitions|campaigns)\/([a-z0-9][a-z0-9-]{0,190})/gi;

/** What the member asked to share plus links in the text, checked: live petitions, published campaigns. */
async function resolveRefInputs(asked: Array<{ kind: string; slug: string }>, body: string): Promise<Array<{ ref: ChatRefKind; id: string }>> {
  const wanted: Array<{ kind: ChatRefKind; slug: string }> = [];
  const push = (kind: string, slug: string) => {
    const k = kind === "petition" || kind === "petitions" ? "petition" : kind === "campaign" || kind === "campaigns" ? "campaign" : null;
    if (k && slug && !wanted.some((w) => w.kind === k && w.slug === slug)) wanted.push({ kind: k, slug: slug.toLowerCase() });
  };
  for (const a of asked) push(a.kind, a.slug);
  for (const m of body.matchAll(REF_LINK)) push(m[1].toLowerCase(), m[2]);
  const list = wanted.slice(0, MAX_REFS);
  if (!list.length) return [];
  const pSlugs = list.filter((x) => x.kind === "petition").map((x) => x.slug);
  const cSlugs = list.filter((x) => x.kind === "campaign").map((x) => x.slug);
  const [ps, cs] = await Promise.all([
    pSlugs.length ? prisma.petition.findMany({ where: { slug: { in: pSlugs }, status: { in: ["APPROVED", "CLOSED"] } }, select: { id: true, slug: true } }) : [],
    cSlugs.length ? prisma.campaign.findMany({ where: { slug: { in: cSlugs }, status: "PUBLISHED" }, select: { id: true, slug: true } }) : [],
  ]);
  return list.flatMap((x) => {
    const row = (x.kind === "petition" ? ps : cs).find((r) => r.slug === x.slug);
    return row ? [{ ref: x.kind, id: row.id }] : [];
  });
}

/**
 * What a member can share in this room: the group's missions and the
 * petitions it backs (group rooms), and a title search across live
 * petitions and published campaigns.
 */
export async function listShareables(opts: { slug: string; viewerId: string; q?: string | null }) {
  const room = await getRoomForUser({ viewerId: opts.viewerId, slug: opts.slug });
  if (!room || !room.canRead) return null;
  const q = (opts.q ?? "").trim().slice(0, 80);
  const groupId = room.group?.id ?? null;
  const [missions, groupPetitions, petitions, campaigns] = await Promise.all([
    groupId
      ? prisma.campaign.findMany({ where: { groupId, status: "PUBLISHED", ...(q ? { title: { contains: q } } : {}) }, orderBy: [{ endsAt: { sort: "desc", nulls: "first" } }, { publishedAt: "desc" }], take: 12, select: CAMPAIGN_REF_SELECT })
      : [],
    groupId
      ? prisma.groupPetition.findMany({
          where: { groupId, removedAt: null, petition: { status: { in: ["APPROVED", "CLOSED"] }, ...(q ? { title: { contains: q } } : {}) } },
          orderBy: { createdAt: "desc" },
          take: 12,
          select: { petition: { select: PETITION_REF_SELECT } },
        })
      : [],
    prisma.petition.findMany({
      where: { status: "APPROVED", ...(q ? { title: { contains: q } } : {}) },
      orderBy: q ? { signatureCount: "desc" } : { createdAt: "desc" },
      take: 20,
      select: PETITION_REF_SELECT,
    }),
    prisma.campaign.findMany({
      where: { status: "PUBLISHED", OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }], ...(q ? { title: { contains: q } } : {}) },
      orderBy: { publishedAt: "desc" },
      take: 20,
      select: CAMPAIGN_REF_SELECT,
    }),
  ]);
  // Each item once: the group's own lists win, the general lists skip them.
  const seen = new Set([...missions.map((c) => c.id), ...groupPetitions.map((g) => g.petition.id)]);
  return {
    missions: missions.map(campaignRef),
    groupPetitions: groupPetitions.map((g) => petitionRef(g.petition)),
    petitions: petitions.filter((p) => !seen.has(p.id)).slice(0, 8).map(petitionRef),
    campaigns: campaigns.filter((c) => !seen.has(c.id)).slice(0, 8).map(campaignRef),
  };
}

type MsgRow = {
  id: string;
  authorId: string | null;
  authorNameSnapshot: string;
  authorAvatarSnapshot: string | null;
  body: string;
  isAnonymous: boolean;
  isPinned: boolean;
  status: "PUBLISHED" | "PENDING" | "REMOVED";
  editedAt: Date | null;
  attachments: unknown;
  createdAt: Date;
  replyTo?: {
    id: string;
    authorNameSnapshot: string;
    isAnonymous: boolean;
    body: string;
  } | null;
  reactions?: Array<{ emoji: string; userId: string }>;
};

export function parseAttachments(raw: unknown): Array<{ url: string; alt?: string | null }> {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((i) =>
    i && typeof i === "object" && "url" in i && typeof (i as { url: unknown }).url === "string"
      ? [{ url: (i as { url: string }).url, alt: typeof (i as { alt?: unknown }).alt === "string" ? (i as { alt: string }).alt : null }]
      : [],
  );
}

function mapMessage(m: MsgRow, viewerId: string | null): ChatMessageDto {
  const agg = new Map<string, { count: number; mine: boolean }>();
  for (const rx of m.reactions ?? []) {
    const cur = agg.get(rx.emoji) ?? { count: 0, mine: false };
    cur.count += 1;
    if (viewerId && rx.userId === viewerId) cur.mine = true;
    agg.set(rx.emoji, cur);
  }
  const reactions = [...agg.entries()]
    .map(([emoji, v]) => ({ emoji, count: v.count, mine: v.mine }))
    .sort((a, b) => b.count - a.count);

  // An anonymous message is anonymous on the wire, not just on screen.
  // The row keeps the real author (moderators need it, through the
  // admin API); every member, including through the stream and sync
  // routes, gets no id, no name and no photo. The author still sees
  // their own message as theirs (`isOwn`).
  const own = viewerId !== null && m.authorId === viewerId;
  const hidden = m.isAnonymous && !own;

  return {
    id: m.id,
    authorId: hidden ? null : m.authorId,
    authorName: hidden ? "Anonymous member" : m.authorNameSnapshot,
    authorAvatar: hidden ? null : m.authorAvatarSnapshot,
    body: m.body,
    isAnonymous: m.isAnonymous,
    isPinned: m.isPinned,
    isOwn: own,
    pending: m.status === "PENDING",
    edited: !!m.editedAt,
    createdAt: m.createdAt.toISOString(),
    replyTo: m.replyTo
      ? {
          id: m.replyTo.id,
          authorName: m.replyTo.isAnonymous ? "Anonymous member" : m.replyTo.authorNameSnapshot,
          body: m.replyTo.body,
        }
      : null,
    reactions,
    attachments: parseAttachments(m.attachments),
    refs: [],
  };
}

function maskDto(m: ChatMessageDto, mask: Masker): ChatMessageDto {
  m.body = mask(m.body);
  if (m.replyTo) m.replyTo.body = mask(m.replyTo.body);
  return m;
}

const MSG_INCLUDE = {
  replyTo: { select: { id: true, authorNameSnapshot: true, isAnonymous: true, body: true } },
  reactions: { select: { emoji: true, userId: true } },
} as const;

/* ── browse ──────────────────────────────────────────────────── */

export async function listRoomsForUser(opts: { viewerId: string; countryId?: string }) {
  // A group's chat is reached from the group, and only by its members.
  const where: Prisma.ChatRoomWhereInput = { status: "ACTIVE", groupId: null };
  if (opts.countryId) where.OR = [{ countryId: null }, { countryId: opts.countryId }];

  const rooms = await prisma.chatRoom.findMany({
    where,
    orderBy: [{ isFeatured: "desc" }, { sortOrder: "asc" }, { name: "asc" }],
    include: { category: { select: { id: true, name: true, sortOrder: true } } },
  });

  const memberships = rooms.length
    ? await prisma.chatMembership.findMany({
        where: { userId: opts.viewerId, roomId: { in: rooms.map((r) => r.id) } },
        select: { roomId: true, status: true, lastReadAt: true },
      })
    : [];
  const memMap = new Map(memberships.map((m) => [m.roomId, m]));

  // Unread counts for the rooms this viewer has actively joined.
  const activeMems = memberships.filter((m) => m.status === "ACTIVE" && m.lastReadAt);
  const unreadPairs = await Promise.all(
    activeMems.map(async (m) => {
      const count = await prisma.chatMessage.count({
        where: {
          roomId: m.roomId,
          status: "PUBLISHED",
          createdAt: { gt: m.lastReadAt! },
          NOT: { authorId: opts.viewerId },
        },
      });
      return [m.roomId, count] as const;
    }),
  );
  const unreadMap = new Map(unreadPairs);

  return rooms.map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    description: r.description,
    tier: r.tier,
    emoji: r.emoji,
    color: r.color,
    categoryId: r.categoryId,
    categoryName: r.category?.name ?? null,
    categorySort: r.category?.sortOrder ?? 9999,
    memberCount: r.memberCount,
    messageCount: r.messageCount,
    membership: memMap.get(r.id)?.status ?? null,
    isMember: memMap.get(r.id)?.status === "ACTIVE",
    unread: unreadMap.get(r.id) ?? 0,
  }));
}

export async function getRoomForUser(opts: { viewerId: string; slug: string }) {
  const r = await prisma.chatRoom.findUnique({
    where: { slug: opts.slug },
    include: { category: { select: { name: true } } },
  });
  if (!r) return null;

  const membership = await prisma.chatMembership.findUnique({
    where: { roomId_userId: { roomId: r.id, userId: opts.viewerId } },
  });
  const isMember = membership?.status === "ACTIVE";
  const banned = membership?.status === "BANNED";
  const isModerator = isMember && membership?.role === "MODERATOR";
  const canRead = r.tier === "PUBLIC" ? true : isMember;
  const canPost = r.status === "ACTIVE" && !banned && (r.tier === "PUBLIC" || isMember);

  // Will the viewer's next message wait for a moderator?
  const postNeedsApproval =
    firstPostHeld(r.tier) && isMember && !isModerator &&
    !(await firstPostCleared(r.id, opts.viewerId, membership?.firstPostApproved ?? false));
  // Join requests waiting — only moderators are told.
  const pendingRequests = isModerator
    ? await prisma.chatMembership.count({ where: { roomId: r.id, status: "PENDING" } })
    : 0;

  const pinnedRows = canRead
    ? await prisma.chatMessage.findMany({
        where: { roomId: r.id, isPinned: true, status: "PUBLISHED" },
        orderBy: { createdAt: "desc" },
        take: 3,
        select: { id: true, authorNameSnapshot: true, isAnonymous: true, body: true },
      })
    : [];
  const roomMask = await getMasker();
  const group = r.groupId ? await prisma.group.findUnique({ where: { id: r.groupId }, select: { id: true, slug: true, name: true } }) : null;

  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    description: r.description,
    rulesText: r.rulesText,
    tier: r.tier,
    status: r.status,
    emoji: r.emoji,
    color: r.color,
    allowAnonymous: r.allowAnonymous,
    slowModeSeconds: r.slowModeSeconds,
    categoryName: r.category?.name ?? null,
    memberCount: r.memberCount,
    messageCount: r.messageCount,
    membershipStatus: membership?.status ?? null,
    firstPostApproved: membership?.firstPostApproved ?? false,
    isMember,
    isModerator,
    banned,
    canRead,
    canPost,
    // Cavalry rooms don't queue: verified members join at once and
    // everyone else is told to get verified (see joinRoom).
    joinNeedsApproval: joinNeedsApproval(r.tier) && r.tier !== "CAVALRY",
    joinNeedsVerification:
      r.tier === "CAVALRY" && !membership && !isCavalryVerified(await verifiedKinds(opts.viewerId)),
    requestPending: membership?.status === "PENDING",
    postNeedsApproval,
    pendingRequests,
    /** Set for a group's chat: joining and leaving happen on the group. */
    group,
    pinned: pinnedRows.map((p) => ({
      id: p.id,
      authorName: p.isAnonymous ? "Anonymous member" : p.authorNameSnapshot,
      body: roomMask(p.body),
    })),
  };
}

/* ── join / leave ────────────────────────────────────────────── */

/**
 * Join a room. `joined` = ACTIVE now; `pending` = a join request is
 * waiting for a room moderator or an admin (CRISIS / CAVALRY tiers).
 */
export async function joinRoom(opts: {
  slug: string;
  viewerId: string;
  userName: string;
  userAvatar: string | null;
}): Promise<{ joined: boolean; pending: boolean }> {
  const room = await prisma.chatRoom.findUnique({ where: { slug: opts.slug } });
  if (!room) throw new Error("Room not found");
  if (room.status !== "ACTIVE") throw new Error("This room is archived.");
  if (room.groupId) throw new Error("Join the group to chat with its members.");
  const existing = await prisma.chatMembership.findUnique({
    where: { roomId_userId: { roomId: room.id, userId: opts.viewerId } },
  });
  if (existing) {
    if (existing.status === "BANNED") throw new Error("You can't join this room.");
    return existing.status === "PENDING" ? { joined: false, pending: true } : { joined: true, pending: false };
  }

  // Cavalry rooms are for verified first responders and rescue
  // organisations (docs/features/cavalry.md). Verification already is
  // the approval, so a verified member joins straight away; anyone else
  // is told how to get verified rather than left in a queue.
  let autoApproved = false;
  if (room.tier === "CAVALRY") {
    const kinds = await verifiedKinds(opts.viewerId);
    if (!isCavalryVerified(kinds)) {
      throw new Error(
        "Cavalry rooms are for verified first responders and rescue organisations. Apply under Settings → Verification.",
      );
    }
    autoApproved = true;
  }

  if (joinNeedsApproval(room.tier) && !autoApproved) {
    // Not counted in memberCount until approved.
    await prisma.chatMembership.create({
      data: {
        roomId: room.id,
        userId: opts.viewerId,
        userName: opts.userName,
        userAvatar: opts.userAvatar,
        status: "PENDING",
        firstPostApproved: false,
      },
    });
    const mods = (await roomModeratorIds(room.id)).filter((id) => id !== opts.viewerId);
    await createManyUserNotifications(mods, {
      type: "SYSTEM",
      title: `Join request in ${room.name}`,
      body: `${opts.userName} asked to join. Approve or decline from the room's member list.`,
      actionUrl: `/chatrooms/${room.slug}`,
    });
    // Admins see these in the room's "Pending members" count; there is
    // no AdminNotifType for chat yet (adding one is a schema change).
    return { joined: false, pending: true };
  }

  await prisma.$transaction([
    prisma.chatMembership.create({
      data: {
        roomId: room.id,
        userId: opts.viewerId,
        userName: opts.userName,
        userAvatar: opts.userAvatar,
        status: "ACTIVE",
        firstPostApproved: !firstPostHeld(room.tier),
        lastReadAt: new Date(),
      },
    }),
    prisma.chatRoom.update({ where: { id: room.id }, data: { memberCount: { increment: 1 } } }),
  ]);
  return { joined: true, pending: false };
}

/**
 * Leave a room (or withdraw a pending join request).
 *
 * A BANNED membership is NOT deleted: the row is the ban. Deleting it
 * used to let a banned member leave and immediately re-join.
 */
export async function leaveRoom(opts: { slug: string; viewerId: string }) {
  const room = await prisma.chatRoom.findUnique({ where: { slug: opts.slug }, select: { id: true, groupId: true } });
  if (!room) throw new Error("Room not found");
  if (room.groupId) throw new Error("Leave the group to leave its chat.");
  const existing = await prisma.chatMembership.findUnique({
    where: { roomId_userId: { roomId: room.id, userId: opts.viewerId } },
    select: { id: true, status: true },
  });
  if (!existing || existing.status === "BANNED") return { left: true };
  await prisma.$transaction([
    prisma.chatMembership.delete({ where: { id: existing.id } }),
    ...(existing.status === "ACTIVE"
      ? [prisma.chatRoom.update({ where: { id: room.id }, data: { memberCount: { decrement: 1 } } })]
      : []),
  ]);
  return { left: true };
}

/* ── members roster ──────────────────────────────────────────── */

export async function listRoomMembers(roomId: string) {
  const rows = await prisma.chatMembership.findMany({
    where: { roomId, status: "ACTIVE" },
    orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
    take: 200,
    select: { userId: true, userName: true, userAvatar: true, role: true },
  });
  return rows.map((m) => ({
    userId: m.userId,
    userName: m.userName,
    userAvatar: m.userAvatar,
    role: m.role,
  }));
}

/* ── join requests (room moderators) ─────────────────────────── */

async function requireRoomModBySlug(viewerId: string, slug: string) {
  const room = await prisma.chatRoom.findUnique({ where: { slug }, select: { id: true, slug: true, name: true } });
  if (!room) throw new Error("Room not found");
  const mem = await prisma.chatMembership.findUnique({
    where: { roomId_userId: { roomId: room.id, userId: viewerId } },
    select: { role: true, status: true },
  });
  if (!mem || mem.status !== "ACTIVE" || mem.role !== "MODERATOR") throw new Error("Moderators only");
  return room;
}

export async function listJoinRequests(viewerId: string, slug: string) {
  const room = await requireRoomModBySlug(viewerId, slug);
  const rows = await prisma.chatMembership.findMany({
    where: { roomId: room.id, status: "PENDING" },
    orderBy: { joinedAt: "asc" },
    take: 200,
    select: { userId: true, userName: true, userAvatar: true, joinedAt: true },
  });
  return rows.map((r) => ({
    userId: r.userId,
    userName: r.userName,
    userAvatar: r.userAvatar,
    requestedAt: r.joinedAt.toISOString(),
  }));
}

/**
 * Approve (PENDING → ACTIVE, counted in memberCount) or decline (the
 * request row is deleted, so the member may ask again later).
 */
export async function decideJoinRequest(opts: {
  viewerId: string;
  slug: string;
  userId: string;
  approve: boolean;
}): Promise<void> {
  const room = await requireRoomModBySlug(opts.viewerId, opts.slug);
  const mem = await prisma.chatMembership.findUnique({
    where: { roomId_userId: { roomId: room.id, userId: opts.userId } },
    select: { id: true, status: true },
  });
  if (!mem || mem.status !== "PENDING") throw new Error("Request not found");
  if (opts.approve) {
    await prisma.$transaction([
      prisma.chatMembership.update({
        where: { id: mem.id },
        data: { status: "ACTIVE", joinedAt: new Date(), lastReadAt: new Date() },
      }),
      prisma.chatRoom.update({ where: { id: room.id }, data: { memberCount: { increment: 1 } } }),
    ]);
  } else {
    await prisma.chatMembership.delete({ where: { id: mem.id } });
  }
  await createUserNotification({
    userId: opts.userId,
    type: "SYSTEM",
    title: opts.approve ? `You're in: ${room.name}` : `Your request to join ${room.name} wasn't approved`,
    body: opts.approve ? "A moderator approved your request to join." : null,
    actionUrl: `/chatrooms/${room.slug}`,
  });
}

/* ── messages ────────────────────────────────────────────────── */

/**
 * What a viewer may see in a room: PUBLISHED, their own PENDING (and
 * everyone's PENDING for a room moderator), never REMOVED, never from
 * someone they blocked.
 */
function visibleWhere(opts: {
  roomId: string;
  viewerId: string | null;
  blockedIds?: string[];
  moderator?: boolean;
}): Prisma.ChatMessageWhereInput {
  return {
    roomId: opts.roomId,
    // Anonymous messages stay visible to a blocker: hiding them would
    // say which anonymous messages the blocked member wrote.
    ...(opts.blockedIds && opts.blockedIds.length
      ? { AND: [{ OR: [{ authorId: null }, { authorId: { notIn: opts.blockedIds } }, { isAnonymous: true }] }] }
      : {}),
    OR: [
      { status: "PUBLISHED" },
      ...(opts.moderator
        ? [{ status: "PENDING" as const }]
        : opts.viewerId
          ? [{ status: "PENDING" as const, authorId: opts.viewerId }]
          : []),
    ],
  };
}

export async function listMessages(opts: {
  roomId: string;
  viewerId: string | null;
  before?: string | null;
  after?: string | null;
  limit?: number;
  blockedIds?: string[];
  /** Room moderators also see everyone's PENDING messages (to approve them). */
  moderator?: boolean;
}) {
  const limit = Math.min(50, Math.max(10, opts.limit ?? 30));
  const visible = visibleWhere(opts);

  // Cursors are (createdAt, id), not createdAt alone — see @/lib/cursor
  // for what paging on the timestamp by itself was quietly dropping.
  if (opts.after) {
    const cursor = parseCursor(opts.after);
    const rows = await prisma.chatMessage.findMany({
      where: cursor ? { AND: [visible, newerThan(cursor)] } : visible,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: 100,
      include: MSG_INCLUDE,
    });
    const maskA = await getMasker();
    const newest = rows[rows.length - 1];
    return {
      items: await withRefs(rows, rows.map((m) => maskDto(mapMessage(m, opts.viewerId), maskA))),
      hasMoreBefore: false,
      beforeCursor: null,
      // Where the next poll should resume. The caller must use this
      // rather than re-deriving it from the last item's timestamp,
      // which is how the tie got lost in the first place.
      afterCursor: newest ? encodeCursor(newest.createdAt, newest.id) : opts.after,
    };
  }

  const beforeCur = parseCursor(opts.before);
  const where: Prisma.ChatMessageWhereInput = beforeCur
    ? { AND: [visible, olderThan(beforeCur)] }
    : visible;
  const rows = await prisma.chatMessage.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    include: MSG_INCLUDE,
  });
  const hasMore = rows.length > limit;
  const slice = hasMore ? rows.slice(0, limit) : rows;
  const oldest = slice[slice.length - 1];
  const beforeCursor = hasMore && oldest ? encodeCursor(oldest.createdAt, oldest.id) : null;
  const mask = await getMasker();
  const items = await withRefs(slice, [...slice].reverse().map((m) => maskDto(mapMessage(m, opts.viewerId), mask)));
  // Same shape on both branches so callers don't have to narrow.
  return { items, hasMoreBefore: hasMore, beforeCursor, afterCursor: null };
}

export async function postMessage(opts: {
  slug: string;
  viewerId: string;
  userName: string;
  userAvatar: string | null;
  body: string;
  isAnonymous?: boolean;
  replyToId?: string | null;
  attachments?: Array<{ url: string; alt?: string | null }>;
  mentions?: string[];
  /** Petitions / campaigns to show as cards: [{ kind: "petition" | "campaign", slug }]. */
  refs?: Array<{ kind: string; slug: string }>;
}): Promise<{ message: ChatMessageDto; pending: boolean }> {
  const body = opts.body.trim();
  const cdnBase = await getUploadBase();
  const attachments = (opts.attachments ?? [])
    // Only pictures uploaded here (see isOwnUpload).
    .filter((a) => a && isOwnUpload(a.url, cdnBase))
    .slice(0, 4)
    .map((a) => ({ url: a.url, alt: a.alt ?? null }));
  if (body.length > CHAT_BODY_MAX) throw new Error(`Message is too long (${body.length}/${CHAT_BODY_MAX}).`);
  const refs = await resolveRefInputs(opts.refs ?? [], body);
  if (!body && attachments.length === 0 && refs.length === 0) throw new Error("Message can't be empty.");

  const room = await prisma.chatRoom.findUnique({ where: { slug: opts.slug } });
  if (!room) throw new Error("Room not found");
  if (room.status !== "ACTIVE") throw new Error("This room is archived.");

  const anon = room.allowAnonymous ? !!opts.isAnonymous : false;

  let membership = await prisma.chatMembership.findUnique({
    where: { roomId_userId: { roomId: room.id, userId: opts.viewerId } },
  });
  if (membership?.status === "BANNED") throw new Error("You can't post in this room.");

  const isMod = membership?.role === "MODERATOR" && membership.status === "ACTIVE";

  // Slow mode (moderators exempt).
  if (room.slowModeSeconds > 0 && !isMod && membership?.lastPostAt) {
    const waited = (Date.now() - membership.lastPostAt.getTime()) / 1000;
    if (waited < room.slowModeSeconds) {
      const left = Math.ceil(room.slowModeSeconds - waited);
      throw new Error(`Slow mode is on — wait ${left}s before posting again.`);
    }
  }

  let pending = false;
  if (room.tier === "PUBLIC") {
    if (!membership) {
      membership = await prisma.chatMembership.create({
        data: {
          roomId: room.id,
          userId: opts.viewerId,
          userName: opts.userName,
          userAvatar: opts.userAvatar,
          status: "ACTIVE",
          firstPostApproved: true,
        },
      });
      await prisma.chatRoom.update({ where: { id: room.id }, data: { memberCount: { increment: 1 } } });
    }
  } else {
    if (!membership || membership.status !== "ACTIVE") throw new Error("Join this room to post.");
    // First-post approval: a member's first message in a non-PUBLIC room
    // waits for a room moderator (or an admin). Moderators are exempt.
    if (firstPostHeld(room.tier) && !isMod) {
      const cleared = await firstPostCleared(room.id, opts.viewerId, membership.firstPostApproved);
      if (cleared && !membership.firstPostApproved) {
        await prisma.chatMembership.update({ where: { id: membership.id }, data: { firstPostApproved: true } });
      }
      if (!cleared) {
        // One message in the queue at a time — the rest would only pile up unseen.
        const waiting = await prisma.chatMessage.count({
          where: { roomId: room.id, authorId: opts.viewerId, status: "PENDING" },
        });
        if (waiting > 0) {
          throw new Error("Your first message is still waiting for a moderator. You can post again once it's approved.");
        }
        pending = true;
      }
    }
  }

  // Validate reply target belongs to this room.
  let replyToId: string | null = null;
  let parentAuthorId: string | null = null;
  if (opts.replyToId) {
    const parent = await prisma.chatMessage.findUnique({
      where: { id: opts.replyToId },
      select: { roomId: true, status: true, authorId: true },
    });
    if (parent && parent.roomId === room.id && parent.status === "PUBLISHED") {
      replyToId = opts.replyToId;
      parentAuthorId = parent.authorId;
    }
  }

  const created = await prisma.chatMessage.create({
    data: {
      roomId: room.id,
      authorId: opts.viewerId,
      authorNameSnapshot: opts.userName,
      authorAvatarSnapshot: opts.userAvatar,
      body,
      isAnonymous: anon,
      status: pending ? "PENDING" : "PUBLISHED",
      replyToId,
      attachments: attachments.length + refs.length > 0 ? [...attachments, ...refs] : undefined,
    },
  });

  await prisma.chatMembership.update({
    where: { roomId_userId: { roomId: room.id, userId: opts.viewerId } },
    data: { lastPostAt: new Date() },
  });
  if (!pending) {
    await prisma.chatRoom.update({ where: { id: room.id }, data: { messageCount: { increment: 1 } } });

    const senderLabel = anon ? "Someone" : opts.userName;
    if (replyToId && parentAuthorId && parentAuthorId !== opts.viewerId) {
      await createUserNotification({
        userId: parentAuthorId,
        type: "CHAT_REPLY",
        title: `${senderLabel} replied to you`,
        body: body.slice(0, 120) || (refs.length ? "Shared something with you" : "Sent an image"),
        actionUrl: `/chatrooms/${room.slug}`,
      });
    }
    if (opts.mentions?.length) {
      const ids = [...new Set(opts.mentions)].filter((id) => id && id !== opts.viewerId && id !== parentAuthorId);
      if (ids.length) {
        const mentioned = await prisma.chatMembership.findMany({
          where: { roomId: room.id, userId: { in: ids }, status: "ACTIVE" },
          select: { userId: true },
        });
        await createManyUserNotifications(mentioned.map((m) => m.userId), {
          type: "CHAT_MENTION",
          title: `${senderLabel} mentioned you in ${room.name}`,
          body: body.slice(0, 120),
          actionUrl: `/chatrooms/${room.slug}`,
        });
      }
    }
  } else {
    // Held for review: tell the room's moderators (no reply / mention
    // notifications go out for a message nobody can see yet).
    const mods = (await roomModeratorIds(room.id)).filter((id) => id !== opts.viewerId);
    await createManyUserNotifications(mods, {
      type: "SYSTEM",
      title: `A first message is waiting in ${room.name}`,
      body: "Open the room to approve or remove it.",
      actionUrl: `/chatrooms/${room.slug}`,
    });
  }

  const full = await prisma.chatMessage.findUnique({ where: { id: created.id }, include: MSG_INCLUDE });
  const mask = await getMasker();
  const [message] = await withRefs([full as MsgRow], [maskDto(mapMessage(full as MsgRow, opts.viewerId), mask)]);
  return { message, pending };
}

/* ── change tracking (SSE `updated` / `deleted`, native sync) ──── */

/*
 * ChatMessage has no updatedAt, so a change is spotted by fingerprint:
 * status (approve / remove / restore), editedAt (edits), isPinned, and
 * the reaction count + newest reaction time. A hard delete shows up as
 * the row going missing.
 */

type SigRow = { id: string; status: string; editedAt: Date | null; isPinned: boolean; createdAt: Date };

async function fingerprint(rows: SigRow[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!rows.length) return out;
  const rx = await prisma.chatMessageReaction.groupBy({
    by: ["messageId"],
    where: { messageId: { in: rows.map((r) => r.id) } },
    _count: { _all: true },
    _max: { createdAt: true },
  });
  const rxMap = new Map(rx.map((g) => [g.messageId, `${g._count._all}@${g._max.createdAt?.getTime() ?? 0}`]));
  for (const r of rows) {
    out.set(r.id, `${r.status}|${r.editedAt?.getTime() ?? 0}|${r.isPinned ? 1 : 0}|${rxMap.get(r.id) ?? "0"}`);
  }
  return out;
}

const SIG_SELECT = { id: true, status: true, editedAt: true, isPinned: true, createdAt: true } as const;

/** Fingerprints of the room's newest `take` messages (any status), oldest first, plus a cursor at the newest. */
export async function latestMessageSignatures(roomId: string, take = 100) {
  const rows = await prisma.chatMessage.findMany({
    where: { roomId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
    select: SIG_SELECT,
  });
  rows.reverse();
  const newest = rows[rows.length - 1];
  return { sigs: await fingerprint(rows), cursor: newest ? encodeCursor(newest.createdAt, newest.id) : null };
}

/** Fingerprints of rows (any status) created after `after`, oldest first, with the next cursor. */
export async function newMessageSignatures(roomId: string, after: string | null) {
  const cur = parseCursor(after);
  const rows = await prisma.chatMessage.findMany({
    where: cur ? { AND: [{ roomId }, newerThan(cur)] } : { roomId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: 200,
    select: SIG_SELECT,
  });
  const newest = rows[rows.length - 1];
  return {
    sigs: await fingerprint(rows),
    statuses: new Map(rows.map((r) => [r.id, r.status])),
    cursor: newest ? encodeCursor(newest.createdAt, newest.id) : after,
  };
}

/** Current fingerprints of specific messages in a room; missing ids were hard-deleted. */
export async function messageSignaturesFor(roomId: string, ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const rows = await prisma.chatMessage.findMany({ where: { roomId, id: { in: ids } }, select: SIG_SELECT });
  return fingerprint(rows);
}

/**
 * The viewer's current copy of the given messages: still-visible ones
 * come back in `updated` (full, masked DTOs), the rest (hard-deleted,
 * REMOVED, PENDING someone else's, from a blocked author, or not in this
 * room) in `deleted`.
 */
export async function messagesForViewer(opts: {
  roomId: string;
  viewerId: string;
  ids: string[];
  blockedIds?: string[];
  moderator?: boolean;
}): Promise<{ updated: ChatMessageDto[]; deleted: string[] }> {
  const ids = [...new Set(opts.ids)].slice(0, 200);
  if (!ids.length) return { updated: [], deleted: [] };
  const rows = await prisma.chatMessage.findMany({
    where: { AND: [visibleWhere(opts), { id: { in: ids } }] },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: MSG_INCLUDE,
  });
  const mask = await getMasker();
  const seen = new Set(rows.map((r) => r.id));
  return {
    updated: await withRefs(rows, rows.map((m) => maskDto(mapMessage(m, opts.viewerId), mask))),
    deleted: ids.filter((id) => !seen.has(id)),
  };
}

/**
 * May this member act on messages in this room (react, report, edit their own)?
 * Public rooms: anyone not banned from it. Other rooms: active members only.
 * Without this, anyone holding a message id could react in a private room
 * (and so notify its author), and a banned member could still edit.
 */
export async function canUseRoom(viewerId: string, roomId: string): Promise<boolean> {
  const [room, membership] = await Promise.all([
    prisma.chatRoom.findUnique({ where: { id: roomId }, select: { tier: true, status: true } }),
    prisma.chatMembership.findUnique({ where: { roomId_userId: { roomId, userId: viewerId } }, select: { status: true } }),
  ]);
  if (!room) return false;
  if (membership?.status === "BANNED") return false;
  return room.tier === "PUBLIC" || membership?.status === "ACTIVE";
}

export async function editOwnMessage(viewerId: string, messageId: string, body: string) {
  const trimmed = body.trim();
  if (!trimmed) throw new Error("Message can't be empty.");
  if (trimmed.length > CHAT_BODY_MAX) throw new Error("Message is too long.");
  const m = await prisma.chatMessage.findUnique({
    where: { id: messageId },
    select: { authorId: true, authorNameSnapshot: true, body: true, status: true, roomId: true },
  });
  if (!m) throw new Error("Message not found");
  if (m.authorId !== viewerId) throw new Error("Not your message");
  if (!(await canUseRoom(viewerId, m.roomId))) throw new Error("You can't change messages in this room any more.");
  if (m.status === "REMOVED") throw new Error("This message was removed.");
  if (m.body !== trimmed) await keepOriginalWords("CHAT_MESSAGE", [{ ...m, id: messageId }], "edited");
  await prisma.chatMessage.update({ where: { id: messageId }, data: { body: trimmed, editedAt: new Date() } });
  const full = await prisma.chatMessage.findUnique({ where: { id: messageId }, include: MSG_INCLUDE });
  const mask = await getMasker();
  const [edited] = await withRefs([full as MsgRow], [maskDto(mapMessage(full as MsgRow, viewerId), mask)]);
  return edited;
}

export async function deleteOwnMessage(viewerId: string, messageId: string) {
  const m = await prisma.chatMessage.findUnique({
    where: { id: messageId },
    select: { authorId: true, roomId: true, status: true },
  });
  if (!m) throw new Error("Message not found");
  if (m.authorId !== viewerId) throw new Error("Not your message");
  // Reported, and nobody has looked yet: hidden instead. See lib/evidence.
  const reported = await prisma.chatMessageReport.count({ where: { messageId, status: "OPEN" } });
  await prisma.$transaction([
    reported
      ? prisma.chatMessage.update({
          where: { id: messageId },
          data: { status: "REMOVED", removedReason: AUTHOR_DELETED, isPinned: false },
        })
      : prisma.chatMessage.delete({ where: { id: messageId } }),
    ...(m.status === "PUBLISHED"
      ? [prisma.chatRoom.update({ where: { id: m.roomId }, data: { messageCount: { decrement: 1 } } })]
      : []),
  ]);
}

/* ── reactions ───────────────────────────────────────────────── */

export async function toggleReaction(viewerId: string, messageId: string, emoji: string) {
  if (!REACTION_EMOJIS.includes(emoji)) throw new Error("Unsupported reaction.");
  const msg = await prisma.chatMessage.findUnique({ where: { id: messageId }, select: { status: true, authorId: true, roomId: true } });
  if (!msg || msg.status === "REMOVED") throw new Error("Message not found");
  if (!(await canUseRoom(viewerId, msg.roomId))) throw new Error("Message not found");
  const existing = await prisma.chatMessageReaction.findUnique({
    where: { messageId_userId_emoji: { messageId, userId: viewerId, emoji } },
    select: { id: true },
  });
  if (existing) {
    await prisma.chatMessageReaction.delete({ where: { id: existing.id } });
  } else {
    await prisma.chatMessageReaction.create({ data: { messageId, userId: viewerId, emoji } });
    if (msg.authorId && msg.authorId !== viewerId) {
      const room = await prisma.chatRoom.findUnique({ where: { id: msg.roomId }, select: { slug: true } });
      await createUserNotification({
        userId: msg.authorId,
        type: "CHAT_REACTION",
        title: `Someone reacted ${emoji} to your message`,
        actionUrl: room ? `/chatrooms/${room.slug}` : null,
      });
    }
  }
  const count = await prisma.chatMessageReaction.count({ where: { messageId, emoji } });
  return { emoji, count, mine: !existing };
}

/* ── report a message ────────────────────────────────────────── */

export async function reportMessage(opts: {
  viewerId: string;
  messageId: string;
  reason: ReportReason;
  notes?: string;
}): Promise<{ duplicate: boolean }> {
  const msg = await prisma.chatMessage.findUnique({
    where: { id: opts.messageId },
    select: { id: true, roomId: true, authorNameSnapshot: true, isAnonymous: true, body: true },
  });
  if (!msg) throw new Error("Message not found");
  if (!(await canUseRoom(opts.viewerId, msg.roomId))) throw new Error("Message not found");

  // `openMessageId` is set while the report is open and cleared on
  // resolve; the unique index on (reporterId, openMessageId) is what
  // actually stops a double-file. This lookup just makes the ordinary
  // "pressed it twice" case answer politely instead of throwing.
  const dupe = await prisma.chatMessageReport.findFirst({
    where: { openMessageId: opts.messageId, reporterId: opts.viewerId, status: "OPEN" },
    select: { id: true },
  });
  if (dupe) return { duplicate: true };

  try {
    await prisma.$transaction([
      prisma.chatMessageReport.create({
        data: {
          messageId: opts.messageId,
          roomId: msg.roomId,
          reporterId: opts.viewerId,
          reason: opts.reason,
          notes: opts.notes?.trim() || null,
          openMessageId: opts.messageId,
        },
      }),
      prisma.chatMessage.update({ where: { id: opts.messageId }, data: { reportCount: { increment: 1 } } }),
    ]);
  } catch (err) {
    if (
      typeof err === "object" && err !== null &&
      (err as { code?: string }).code === "P2002"
    ) {
      return { duplicate: true };
    }
    throw err;
  }

  const who = msg.isAnonymous ? "an anonymous member" : msg.authorNameSnapshot;
  const snippet = msg.body.replace(/\s+/g, " ").slice(0, 80).trim();
  await createForAllAdmins({
    type: "POST_REPORTED",
    title: "Chat message reported",
    message: `A message by ${who} was flagged: "${snippet}${msg.body.length > 80 ? "…" : ""}"`,
    actionUrl: "/admin/chatrooms",
  });
  return { duplicate: false };
}

export async function markRoomRead(viewerId: string, slug: string): Promise<void> {
  const room = await prisma.chatRoom.findUnique({ where: { slug }, select: { id: true } });
  if (!room) return;
  await prisma.chatMembership.updateMany({
    where: { roomId: room.id, userId: viewerId },
    data: { lastReadAt: new Date() },
  });
}

/* ── per-room moderator actions ──────────────────────────────── */

async function requireRoomMod(viewerId: string, messageId: string) {
  const msg = await prisma.chatMessage.findUnique({
    where: { id: messageId },
    select: { id: true, roomId: true, status: true, authorId: true },
  });
  if (!msg) throw new Error("Message not found");
  const mem = await prisma.chatMembership.findUnique({
    where: { roomId_userId: { roomId: msg.roomId, userId: viewerId } },
    select: { role: true, status: true },
  });
  if (!mem || mem.status !== "ACTIVE" || mem.role !== "MODERATOR") {
    throw new Error("Moderators only");
  }
  return msg;
}

export async function modPinMessage(viewerId: string, messageId: string, pin: boolean) {
  await requireRoomMod(viewerId, messageId);
  await prisma.chatMessage.update({ where: { id: messageId }, data: { isPinned: pin } });
}

export async function modRemoveMessage(viewerId: string, messageId: string) {
  const msg = await requireRoomMod(viewerId, messageId);
  const ops: Prisma.PrismaPromise<unknown>[] = [
    prisma.chatMessage.update({ where: { id: messageId }, data: { status: "REMOVED", isPinned: false } }),
  ];
  if (msg.status === "PUBLISHED") {
    ops.push(prisma.chatRoom.update({ where: { id: msg.roomId }, data: { messageCount: { decrement: 1 } } }));
  }
  await prisma.$transaction(ops);
}

export async function modApproveMessage(viewerId: string, messageId: string) {
  const msg = await requireRoomMod(viewerId, messageId);
  if (msg.status !== "PENDING") return;
  await prisma.$transaction([
    prisma.chatMessage.update({ where: { id: messageId }, data: { status: "PUBLISHED" } }),
    prisma.chatRoom.update({ where: { id: msg.roomId }, data: { messageCount: { increment: 1 } } }),
    ...(msg.authorId
      ? [
          prisma.chatMembership.updateMany({
            where: { roomId: msg.roomId, userId: msg.authorId },
            data: { firstPostApproved: true },
          }),
        ]
      : []),
  ]);
}


/* ── crisis panic ────────────────────────────────────────────── */

/** Tells the room's moderators and every admin: most rooms have no moderator of their own. */
export async function panicAlert(opts: { viewerId: string; viewerName: string; slug: string }) {
  const room = await prisma.chatRoom.findUnique({
    where: { slug: opts.slug },
    select: { id: true, name: true, slug: true, status: true },
  });
  if (!room || room.status !== "ACTIVE") throw new Error("Room not found");

  // Only someone in the room can raise its alarm. Without this, any
  // signed-in account could page every admin about any room, archived
  // ones included, as often as it liked.
  const membership = await prisma.chatMembership.findUnique({
    where: { roomId_userId: { roomId: room.id, userId: opts.viewerId } },
    select: { status: true },
  });
  if (membership?.status !== "ACTIVE") throw new Error("Join the room to ask its moderators for help.");

  // One alert per member per room every 10 minutes, and five an hour
  // overall. A repeat inside the window is NOT an error: the person may
  // really be in trouble, so the route still shows them the crisis
  // lines. It just doesn't page everyone again.
  const perRoom = rateLimit(`panic:${opts.viewerId}:${room.id}`, 1, 10 * 60_000);
  const perHour = rateLimit(`panic:${opts.viewerId}`, 5, 60 * 60_000);
  if (!perRoom.ok || !perHour.ok) return { moderatorsAlerted: 0, alreadyAlerted: true };

  const mods = await prisma.chatMembership.findMany({
    where: { roomId: room.id, role: "MODERATOR", status: "ACTIVE", userId: { not: opts.viewerId } },
    select: { userId: true },
  });
  const [, admins] = await Promise.all([
    createManyUserNotifications(
      mods.map((m) => m.userId),
      {
        type: "CRISIS_ALERT",
        title: `Crisis alert in ${room.name}`,
        body: "A member asked for urgent help. Please check in on the room.",
        actionUrl: `/chatrooms/${room.slug}`,
      },
    ),
    createForAllAdmins({
      type: "POST_REPORTED",
      title: `URGENT: crisis alert in ${room.name}`,
      message: `${opts.viewerName} asked for urgent help. Please check in on them now.`,
      actionUrl: `/admin/chatrooms/${room.id}`,
    }),
  ]);
  return { moderatorsAlerted: mods.length + admins, alreadyAlerted: false };
}
