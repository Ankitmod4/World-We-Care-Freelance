/**
 * The Confession Wall — the member side.
 *
 * A place to say the thing you would not put on your own profile.
 * Anonymous by default; the author can choose to be named.
 *
 * PUBLISHING (Robert's question 2.2, our suggestion C until he says
 * otherwise): a confession goes up straight away, UNLESS
 *   • it contains a banned word — then it is held (status PENDING,
 *     heldReason "WORDS") for a Confession Moderator to look at; or
 *   • the `confessions.requireApproval` setting is on — then every
 *     confession is held (heldReason "REVIEW").
 * Held ones are visible to their author with a note saying why, and to
 * nobody else.
 *
 * ANONYMITY. `authorId` is always stored, for accountability, and is
 * never sent to anybody but the author themselves while the confession
 * is anonymous — not on the wall, not in the moderators' list. A
 * moderator can see who wrote one only through `revealConfessionAuthor`
 * (confessions-admin.ts), which needs a report against it and is
 * written to the audit log every time (question 2.1).
 *
 * Text is masked for banned words when READ, as everywhere else on the
 * site, so a word added to the list later disappears from old posts
 * too.
 */

import type { Prisma, ConfessionStatus } from "@prisma/client";
import { prisma } from "./db";
import { getMasker, containsBannedWord } from "./banned-words";
import { getSetting } from "./settings";
import { hasCategories } from "./post-categories";
import { reactionOutcome } from "./reaction-toggle";
import type { ReactionType } from "./reactions";
import { createForAdminsAllowed } from "./admin-notifications";
import { notifyConfessionSupport } from "./notifications";
import {
  attachedAssetId,
  readVideo,
  resolveAttachedVideo,
  type AttachedVideo,
} from "./attached-media";
import { discardVideo } from "./video-status";
import { deleteMediaByUrls } from "./media";

export const CONFESSION_BODY_MAX = 5000;
export const CONFESSION_SEARCH_MAX = 100;
/** Setting key: hold every new confession for a moderator. */
export const REQUIRE_APPROVAL_KEY = "confessions.requireApproval";

export type ConfessionSort = "new" | "top" | "discussed";
export const CONFESSION_SORTS: readonly ConfessionSort[] = ["new", "top", "discussed"];
export function isConfessionSort(x: unknown): x is ConfessionSort {
  return typeof x === "string" && (CONFESSION_SORTS as readonly string[]).includes(x);
}

/** Why a confession was held instead of going straight up. */
export type HeldReason = "WORDS" | "REVIEW";

export interface ConfessionItem {
  id: string;
  /** null when anonymous — a profile link would undo it. */
  authorId: string | null;
  authorName: string;
  authorAvatar: string | null;
  body: string;
  isAnonymous: boolean;
  supportCount: number;
  commentCount: number;
  /** Which reaction the viewer left, or null. */
  myReaction: ReactionType | null;
  isOwn: boolean;
  imageUrl: string | null;
  video: AttachedVideo | null;
  status: ConfessionStatus;
  /** Author only: "WORDS" / "REVIEW" while it waits, else null. */
  heldReason: HeldReason | null;
  /** Author only: the moderator's reason when rejected or removed. */
  rejectionReason: string | null;
  category: { id: string; name: string; slug: string; emoji: string | null } | null;
  createdAt: string;
  /** When the author last changed the text, or null. */
  editedAt: string | null;
  /** The author can still change it (waiting or live, not taken down). */
  canEdit: boolean;
}

export interface ConfessionPage {
  items: ConfessionItem[];
  nextCursor: string | null;
}

/* ── cursors ───────────────────────────────────────────────────── */

/*
 * "new" pages by (createdAt, id), which is stable while people post.
 * "top" and "discussed" order by a counter that moves under you, so a
 * keyset cursor on them would skip and repeat; they page by offset,
 * which at worst repeats a card — the lesser fault on a wall.
 */
function encodeCursor(row: { createdAt: Date; id: string }): string {
  return Buffer.from(`${row.createdAt.toISOString()}|${row.id}`).toString("base64url");
}
function decodeCursor(cursor: string): { createdAt: Date; id: string } | null {
  try {
    const [iso, id] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
    const d = new Date(iso);
    if (!id || Number.isNaN(d.getTime())) return null;
    return { createdAt: d, id };
  } catch {
    return null;
  }
}
function encodeOffset(n: number): string {
  return Buffer.from(`o:${n}`).toString("base64url");
}
function decodeOffset(cursor: string | null | undefined): number {
  if (!cursor) return 0;
  try {
    const s = Buffer.from(cursor, "base64url").toString("utf8");
    const n = s.startsWith("o:") ? Number(s.slice(2)) : 0;
    return Number.isInteger(n) && n > 0 && n < 100_000 ? n : 0;
  } catch {
    return 0;
  }
}

/* ── posting rules ─────────────────────────────────────────────── */

/** Is this member barred from the wall by a moderator? */
export async function confessionsBlocked(userId: string): Promise<boolean> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { confessionsBlockedAt: true } });
  return !!u?.confessionsBlockedAt;
}

const BLOCKED_MESSAGE = "You can't post on the Confession Wall right now. Contact support if you think this is a mistake.";

/**
 * Should this text wait for a moderator? Null means it can go up now.
 * Banned words win over the setting, so the moderator sees the more
 * useful of the two reasons.
 */
export async function holdReasonFor(body: string): Promise<HeldReason | null> {
  if (await containsBannedWord(body)) return "WORDS";
  if ((await getSetting<boolean>(REQUIRE_APPROVAL_KEY, false)) === true) return "REVIEW";
  return null;
}

async function tellModerators(id: string, reason: HeldReason): Promise<void> {
  await createForAdminsAllowed("confessions.moderate", {
    type: "CONFESSION_PENDING",
    title: "A confession is waiting for review",
    message: reason === "WORDS" ? "It contains a word on the banned list." : "New confessions are held for review.",
    actionUrl: `/admin/confessions/${id}`,
  });
}

/* ── reading ───────────────────────────────────────────────────── */

const categorySelect = { select: { id: true, name: true, slug: true, emoji: true } } as const;

type Row = Prisma.ConfessionGetPayload<{ include: { category: typeof categorySelect } }>;

async function shape(rows: Row[], viewerId: string): Promise<ConfessionItem[]> {
  const ids = rows.map((r) => r.id);
  const mine = ids.length
    ? await prisma.confessionSupport.findMany({
        where: { userId: viewerId, confessionId: { in: ids } },
        select: { confessionId: true, type: true },
      })
    : [];
  const reacted = new Map(mine.map((x) => [x.confessionId, x.type as ReactionType]));

  const authorIds = [...new Set(rows.filter((r) => !r.isAnonymous).map((r) => r.authorId))];
  const users = authorIds.length
    ? await prisma.user.findMany({ where: { id: { in: authorIds } }, select: { id: true, displayName: true, avatarUrl: true } })
    : [];
  const byId = new Map(users.map((u) => [u.id, u]));
  const mask = await getMasker();

  return rows.map((r) => {
    const isOwn = r.authorId === viewerId;
    const live = r.isAnonymous ? undefined : byId.get(r.authorId);
    return {
      id: r.id,
      authorId: r.isAnonymous ? null : r.authorId,
      authorName: r.isAnonymous ? "Anonymous" : live?.displayName ?? r.authorNameSnapshot,
      authorAvatar: r.isAnonymous ? null : live?.avatarUrl ?? r.authorAvatarSnapshot,
      // The author gets their own words back unmasked: they wrote them,
      // and the edit form must not save asterisks over the original. A
      // banned word holds the confession for a moderator anyway.
      body: isOwn ? r.body : mask(r.body),
      isAnonymous: r.isAnonymous,
      supportCount: r.supportCount,
      commentCount: r.commentCount,
      myReaction: reacted.get(r.id) ?? null,
      isOwn,
      imageUrl: r.imageUrl,
      video: readVideo(r.video),
      status: r.status,
      heldReason: isOwn && r.status === "PENDING" ? ((r.heldReason as HeldReason | null) ?? "REVIEW") : null,
      rejectionReason: isOwn ? r.rejectionReason : null,
      category: r.category,
      createdAt: r.createdAt.toISOString(),
      editedAt: r.editedAt?.toISOString() ?? null,
      canEdit: isOwn && (r.status === "PENDING" || r.status === "APPROVED"),
    };
  });
}

/**
 * The wall: APPROVED confessions for everyone, plus the viewer's own at
 * any status, so they can see what happened to theirs.
 */
export async function listConfessions(opts: {
  viewerId: string;
  cursor?: string | null;
  limit?: number;
  blockedIds?: string[];
  categoryId?: string | null;
  q?: string | null;
  sort?: ConfessionSort;
  /** Only the viewer's own, every status. */
  mine?: boolean;
  /** Narrow to one. See getConfession. */
  confessionId?: string;
}): Promise<ConfessionPage> {
  const limit = Math.min(50, Math.max(5, opts.limit ?? 20));
  const sort = opts.sort ?? "new";

  const and: Prisma.ConfessionWhereInput[] = [
    opts.mine ? { authorId: opts.viewerId } : { OR: [{ status: "APPROVED" }, { authorId: opts.viewerId }] },
  ];
  if (opts.blockedIds?.length) {
    // Anonymous ones stay: hiding them would tell you who wrote them.
    and.push({ OR: [{ authorId: { notIn: opts.blockedIds } }, { isAnonymous: true }] });
  }
  if (opts.categoryId) and.push({ categoryId: opts.categoryId });
  const q = opts.q?.trim().slice(0, CONFESSION_SEARCH_MAX);
  // MySQL's default collation compares case-insensitively.
  if (q) and.push({ body: { contains: q } });
  if (opts.confessionId) and.push({ id: opts.confessionId });

  let rows: Row[];
  let nextCursor: string | null = null;

  if (sort === "new") {
    const cursor = opts.cursor ? decodeCursor(opts.cursor) : null;
    if (cursor) {
      and.push({
        OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }],
      });
    }
    const found = await prisma.confession.findMany({
      where: { AND: and },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      include: { category: categorySelect },
    });
    rows = found.slice(0, limit);
    if (found.length > limit) nextCursor = encodeCursor(rows[rows.length - 1]!);
  } else {
    const skip = decodeOffset(opts.cursor);
    const counter = sort === "top" ? "supportCount" : "commentCount";
    const found = await prisma.confession.findMany({
      where: { AND: and },
      orderBy: [{ [counter]: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      skip,
      take: limit + 1,
      include: { category: categorySelect },
    });
    rows = found.slice(0, limit);
    if (found.length > limit) nextCursor = encodeOffset(skip + limit);
  }

  return { items: await shape(rows, opts.viewerId), nextCursor };
}

/** One confession, or null if the viewer may not see it. */
export async function getConfession(
  id: string,
  viewerId: string,
  blockedIds?: string[],
): Promise<ConfessionItem | null> {
  const row = await prisma.confession.findUnique({
    where: { id },
    select: { id: true, status: true, authorId: true, isAnonymous: true },
  });
  if (!row) return null;
  if (row.status !== "APPROVED" && row.authorId !== viewerId) return null;
  if (!row.isAnonymous && blockedIds?.includes(row.authorId)) return null;
  const { items } = await listConfessions({ viewerId, limit: 5, confessionId: id });
  return items.find((i) => i.id === id) ?? null;
}

/* ── writing ───────────────────────────────────────────────────── */

function cleanBody(raw: unknown): string {
  const body = typeof raw === "string" ? raw.trim() : "";
  if (!body) throw new Error("Write your confession first.");
  if (body.length > CONFESSION_BODY_MAX) throw new Error(`Keep it under ${CONFESSION_BODY_MAX} characters.`);
  return body;
}

export async function createConfession(
  userId: string,
  input: {
    body: string;
    imageUrl?: string | null;
    /** A VideoAsset id, never a URL — see resolveAttachedVideo. */
    videoAssetId?: string | null;
    isAnonymous?: boolean;
    authorName: string;
    authorAvatar: string | null;
    /** Through validCategoryId already: a real active category or null. */
    categoryId?: string | null;
  },
): Promise<ConfessionItem> {
  if (await confessionsBlocked(userId)) throw new Error(BLOCKED_MESSAGE);
  const body = cleanBody(input.body);

  /*
   * A category is asked for only when there are some to pick from —
   * the same rule as the gratitude wall. With none defined the
   * composer must still work.
   */
  if (!input.categoryId && (await hasCategories("confession"))) {
    throw new Error("Choose a category before posting.");
  }

  const imageUrl = input.imageUrl?.trim() || null;
  // One square on the card: a photo or a video, never both.
  if (imageUrl && input.videoAssetId?.trim()) throw new Error("Attach a photo or a video, not both.");
  const video = await resolveAttachedVideo(input.videoAssetId, userId);

  const held = await holdReasonFor(body);
  const row = await prisma.confession.create({
    data: {
      authorId: userId,
      authorNameSnapshot: input.authorName,
      authorAvatarSnapshot: input.authorAvatar,
      body,
      imageUrl,
      video: video ? (video as unknown as Prisma.InputJsonObject) : undefined,
      // Anonymous unless they said otherwise. The schema default is
      // true as well; this keeps a caller that forgets on the safe side.
      isAnonymous: input.isAnonymous !== false,
      categoryId: input.categoryId ?? null,
      status: held ? "PENDING" : "APPROVED",
      heldReason: held,
    },
    include: { category: categorySelect },
  });
  if (held) await tellModerators(row.id, held);

  return (await shape([row], userId))[0]!;
}

/**
 * Change your own confession's text or category.
 *
 * The photo or video is not changed here: delete and post again. A
 * confession that has been rejected or taken down cannot be edited back
 * onto the wall.
 *
 * The edited text goes through the same check as a new one. If it now
 * needs a moderator, it comes off the wall until one has looked.
 */
export async function updateConfession(
  userId: string,
  id: string,
  input: { body?: unknown; categoryId?: string | null; categoryGiven?: boolean },
): Promise<ConfessionItem> {
  const row = await prisma.confession.findUnique({
    where: { id },
    select: { authorId: true, status: true, body: true, categoryId: true },
  });
  if (!row || row.authorId !== userId) throw new Error("You can only change your own confessions.");
  if (row.status !== "PENDING" && row.status !== "APPROVED") {
    throw new Error("This confession can't be changed any more.");
  }
  if (await confessionsBlocked(userId)) throw new Error(BLOCKED_MESSAGE);

  const data: Prisma.ConfessionUpdateInput = {};
  let textChanged = false;
  if (input.body !== undefined) {
    const body = cleanBody(input.body);
    if (body !== row.body) {
      data.body = body;
      textChanged = true;
    }
  }
  if (input.categoryGiven) {
    if (!input.categoryId && (await hasCategories("confession"))) throw new Error("Choose a category.");
    if ((input.categoryId ?? null) !== row.categoryId) {
      data.category = input.categoryId ? { connect: { id: input.categoryId } } : { disconnect: true };
    }
  }

  if (textChanged) {
    data.editedAt = new Date();
    const held = await holdReasonFor(data.body as string);
    if (held) {
      data.status = "PENDING";
      data.heldReason = held;
    } else if (row.status === "PENDING") {
      // It was held for a word that is no longer there, and nothing
      // else holds it: it can go up.
      data.status = "APPROVED";
      data.heldReason = null;
    }
    if (held && row.status === "APPROVED") await tellModerators(id, held);
  }

  if (Object.keys(data).length) await prisma.confession.update({ where: { id }, data });
  const item = await getConfession(id, userId);
  if (!item) throw new Error("This confession isn't available.");
  return item;
}

/** Delete your own. What was reported stays in its report's snapshot. */
export async function deleteConfession(userId: string, id: string): Promise<void> {
  const row = await prisma.confession.findUnique({
    where: { id },
    select: { authorId: true, video: true, imageUrl: true },
  });
  if (!row) return;
  if (row.authorId !== userId) throw new Error("You can only delete your own confessions.");
  await prisma.confession.delete({ where: { id } });

  // Files after the row, and failures swallowed: the confession going is
  // what they asked for. Both helpers re-check ownership.
  const assetId = attachedAssetId(row.video);
  if (assetId) await discardVideo(assetId, { id: userId, isAdmin: false }).catch(() => {});
  if (row.imageUrl) await deleteMediaByUrls([row.imageUrl], { ownerId: userId }).catch(() => {});
}

/** Leave, change or take back a reaction. supportCount counts people. */
export async function toggleConfessionReaction(
  userId: string,
  confessionId: string,
  rawType?: unknown,
): Promise<{ supportCount: number; myReaction: ReactionType | null }> {
  const c = await prisma.confession.findUnique({ where: { id: confessionId }, select: { status: true } });
  if (!c || c.status !== "APPROVED") throw new Error("This confession isn't available.");

  const key = { confessionId_userId: { confessionId, userId } };
  const existing = await prisma.confessionSupport.findUnique({ where: key, select: { type: true } });
  const outcome = reactionOutcome((existing?.type as ReactionType) ?? null, rawType);

  if (outcome.kind === "removed") await prisma.confessionSupport.delete({ where: key });
  else if (outcome.kind === "changed") await prisma.confessionSupport.update({ where: key, data: { type: outcome.type } });
  else await prisma.confessionSupport.create({ data: { confessionId, userId, type: outcome.type } });

  // Recounted rather than incremented: a double tap can't drift it.
  const supportCount = await prisma.confessionSupport.count({ where: { confessionId } });
  await prisma.confession.update({ where: { id: confessionId }, data: { supportCount } });
  // The author hears, a few hours apart at most, never who (lib/notifications).
  if (outcome.kind === "added") await notifyConfessionSupport(confessionId, userId);
  return { supportCount, myReaction: outcome.kind === "removed" ? null : outcome.type };
}
