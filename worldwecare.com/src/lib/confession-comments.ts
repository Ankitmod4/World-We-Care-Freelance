/**
 * Comments on confessions.
 *
 * The same shape and rules as gratitude comments (gratitude-comments.ts)
 * — flat list threaded in the client, one level of replies, author
 * snapshots, counts recounted rather than incremented, comments only on
 * live confessions. Two differences, both because this wall is the
 * sensitive one:
 *
 *  • A MODERATOR REMOVES A COMMENT SOFTLY (removedAt), not by deleting
 *    it. It disappears from the thread, with its replies, but stays so
 *    it can be restored and so its report still shows what was said.
 *  • A member blocked from the wall cannot comment either.
 */

import { prisma } from "./db";
import { getHiddenIds, isBlockedBy } from "./blocks";
import { getMasker } from "./banned-words";
import { createUserNotification, notifyCommentReply } from "./notifications";
import { commentReactionResult, reactionOutcome } from "./reaction-toggle";
import type { ReactionType } from "./reactions";
import { confessionsBlocked } from "./confessions";

const BODY_MAX = 4000;

export interface ConfessionCommentItem {
  id: string;
  parentId: string | null;
  authorId: string | null;
  authorName: string;
  authorAvatar: string | null;
  body: string;
  isAnonymous: boolean;
  likeCount: number;
  liked: boolean;
  myReaction: ReactionType | null;
  isOwn: boolean;
  createdAt: string;
}

/** Every visible comment on a confession, oldest first, flat. */
export async function listConfessionComments(
  confessionId: string,
  viewerId?: string | null,
): Promise<ConfessionCommentItem[]> {
  // The thread of a confession nobody may see is not readable either.
  const c = await prisma.confession.findUnique({ where: { id: confessionId }, select: { status: true, authorId: true } });
  if (!c || (c.status !== "APPROVED" && c.authorId !== viewerId)) return [];

  const blockedIds = viewerId ? await getHiddenIds(viewerId) : [];
  const rows = await prisma.confessionComment.findMany({
    where: {
      confessionId,
      removedAt: null,
      // Anonymous comments stay (hiding them would unmask the author).
      ...(blockedIds.length ? { OR: [{ authorId: { notIn: blockedIds } }, { isAnonymous: true }] } : {}),
    },
    orderBy: { createdAt: "asc" },
    take: 500,
  });
  // A reply under a removed comment goes with it.
  const top = new Set(rows.filter((r) => !r.parentId).map((r) => r.id));
  const visible = rows.filter((r) => !r.parentId || top.has(r.parentId));

  const authorIds = [...new Set(visible.filter((r) => !r.isAnonymous).map((r) => r.authorId))];
  const users = authorIds.length
    ? await prisma.user.findMany({ where: { id: { in: authorIds } }, select: { id: true, displayName: true, avatarUrl: true } })
    : [];
  const byId = new Map(users.map((u) => [u.id, u]));

  const mine = new Map<string, ReactionType>(
    viewerId && visible.length
      ? (
          await prisma.confessionCommentReaction.findMany({
            where: { userId: viewerId, commentId: { in: visible.map((r) => r.id) } },
            select: { commentId: true, type: true },
          })
        ).map((x) => [x.commentId, x.type as ReactionType])
      : [],
  );
  const mask = await getMasker();

  return visible.map((r) => {
    const live = r.isAnonymous ? undefined : byId.get(r.authorId);
    return {
      id: r.id,
      parentId: r.parentId,
      authorId: r.isAnonymous ? null : r.authorId,
      authorName: r.isAnonymous ? "Anonymous" : live?.displayName ?? r.authorNameSnapshot,
      authorAvatar: r.isAnonymous ? null : live?.avatarUrl ?? r.authorAvatarSnapshot,
      body: mask(r.body),
      isAnonymous: r.isAnonymous,
      likeCount: r.likeCount,
      liked: mine.has(r.id),
      myReaction: mine.get(r.id) ?? null,
      isOwn: !!viewerId && r.authorId === viewerId,
      createdAt: r.createdAt.toISOString(),
    };
  });
}

export async function addConfessionComment(input: {
  confessionId: string;
  userId: string;
  displayName: string;
  avatarUrl?: string | null;
  body: string;
  isAnonymous?: boolean;
  parentId?: string | null;
}): Promise<{ comment: ConfessionCommentItem; commentCount: number }> {
  const body = input.body.trim();
  if (!body) throw new Error("Write something first.");
  if (body.length > BODY_MAX) throw new Error(`Keep it under ${BODY_MAX} characters.`);
  if (await confessionsBlocked(input.userId)) {
    throw new Error("You can't comment on the Confession Wall right now.");
  }

  const confession = await prisma.confession.findFirst({
    where: { id: input.confessionId, status: "APPROVED" },
    select: { id: true, authorId: true, isAnonymous: true },
  });
  if (!confession || (!confession.isAnonymous && (await isBlockedBy(confession.authorId, input.userId)))) {
    throw new Error("This confession isn't available.");
  }

  // One level of threading, and the parent must be on this confession.
  let parentId: string | null = null;
  let replyTo: string | null = null;
  if (input.parentId) {
    const parent = await prisma.confessionComment.findFirst({
      where: { id: input.parentId, confessionId: input.confessionId, removedAt: null },
      select: { id: true, parentId: true, authorId: true },
    });
    if (!parent) throw new Error("That comment is no longer there.");
    parentId = parent.parentId ?? parent.id;
    replyTo = parent.authorId;
  }

  const row = await prisma.confessionComment.create({
    data: {
      confessionId: input.confessionId,
      authorId: input.userId,
      authorNameSnapshot: input.displayName,
      authorAvatarSnapshot: input.avatarUrl ?? null,
      body,
      isAnonymous: input.isAnonymous ?? false,
      parentId,
    },
  });
  const commentCount = await recountConfessionComments(input.confessionId);

  const url = `/confessions/${input.confessionId}`;
  if (confession.authorId !== input.userId) {
    await createUserNotification({
      userId: confession.authorId,
      type: "CONFESSION_UPDATE",
      title: `${row.isAnonymous ? "Someone" : input.displayName} commented on your confession`,
      body: body.slice(0, 120),
      actionUrl: url,
      email: { label: "See your confession", throttle: true },
    });
  }
  if (replyTo !== confession.authorId) {
    await notifyCommentReply({
      to: replyTo,
      from: { id: input.userId, name: input.displayName, isAnonymous: row.isAnonymous },
      body,
      actionUrl: url,
    });
  }

  const mask = await getMasker();
  return {
    comment: {
      id: row.id,
      parentId: row.parentId,
      authorId: row.isAnonymous ? null : row.authorId,
      authorName: row.isAnonymous ? "Anonymous" : input.displayName,
      authorAvatar: row.isAnonymous ? null : input.avatarUrl ?? null,
      body: mask(row.body),
      isAnonymous: row.isAnonymous,
      likeCount: 0,
      liked: false,
      myReaction: null,
      isOwn: true,
      createdAt: row.createdAt.toISOString(),
    },
    commentCount,
  };
}

/** Delete your own comment; the cascade takes its replies. */
export async function deleteOwnConfessionComment(
  commentId: string,
  userId: string,
): Promise<{ commentCount: number }> {
  const comment = await prisma.confessionComment.findUnique({
    where: { id: commentId },
    select: { id: true, confessionId: true, authorId: true },
  });
  if (!comment) throw new Error("Comment not found");
  if (comment.authorId !== userId) throw new Error("Not your comment");
  await prisma.confessionComment.delete({ where: { id: commentId } });
  return { commentCount: await recountConfessionComments(comment.confessionId) };
}

/** Visible comments only: removed ones and replies under them don't count. */
export async function recountConfessionComments(confessionId: string): Promise<number> {
  const rows = await prisma.confessionComment.findMany({
    where: { confessionId, removedAt: null },
    select: { id: true, parentId: true },
  });
  const top = new Set(rows.filter((r) => !r.parentId).map((r) => r.id));
  const commentCount = rows.filter((r) => !r.parentId || top.has(r.parentId)).length;
  await prisma.confession.update({ where: { id: confessionId }, data: { commentCount } });
  return commentCount;
}

/** Leave, change or take back a reaction on a comment. */
export async function toggleConfessionCommentReaction(
  commentId: string,
  userId: string,
  rawType?: unknown,
): Promise<{ liked: boolean; likeCount: number; myReaction: ReactionType | null }> {
  const c = await prisma.confessionComment.findUnique({
    where: { id: commentId },
    select: { removedAt: true, confession: { select: { status: true } } },
  });
  if (!c || c.removedAt || c.confession.status !== "APPROVED") throw new Error("Comment not found");

  const key = { commentId_userId: { commentId, userId } };
  const existing = await prisma.confessionCommentReaction.findUnique({ where: key, select: { type: true } });
  const outcome = reactionOutcome((existing?.type as ReactionType) ?? null, rawType);

  if (outcome.kind === "removed") await prisma.confessionCommentReaction.delete({ where: key });
  else if (outcome.kind === "changed") await prisma.confessionCommentReaction.update({ where: key, data: { type: outcome.type } });
  else await prisma.confessionCommentReaction.create({ data: { commentId, userId, type: outcome.type } });

  const likeCount = await prisma.confessionCommentReaction.count({ where: { commentId } });
  await prisma.confessionComment.update({ where: { id: commentId }, data: { likeCount } });
  return commentReactionResult(outcome, likeCount);
}
