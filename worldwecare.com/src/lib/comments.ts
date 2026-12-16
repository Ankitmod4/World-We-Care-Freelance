/**
 * User-side comments — read + write.
 *
 * Mirrors the post feed patterns: cursor pagination on
 * (createdAt, id), author name/avatar frozen into a snapshot so a
 * deleted user doesn't blank the thread, and the post's
 * `commentCount` denorm kept in sync inside the same transaction as
 * the insert.
 *
 * Moderation reuses the existing PostComment.status pipeline — the
 * user surface only ever reads PUBLISHED rows.
 *
 * REPLIES ARE ONE LEVEL DEEP. A reply to a reply is filed under the
 * top-level comment (same rule as clip and article comments), the
 * parent must be a published comment on the same post, and the counts
 * (`Post.commentCount`, `PostComment.replyCount`) are recounted, never
 * incremented. The thread pages top-level comments; each one carries
 * its visible replies, oldest first.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { isBlockedBy } from "./blocks";
import { getMasker } from "./banned-words";
import { createUserNotification, notifyCommentReply } from "./notifications";
import { commentReactionResult, reactionOutcome } from "./reaction-toggle";
import type { ReactionType } from "./reactions";
import { ANONYMOUS_NAME, editedStamp } from "./posts-feed";
import { keepOriginalWords } from "./evidence";

export const COMMENT_BODY_MAX = 2000;

export interface FeedComment {
  id: string;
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
  /** Last edit by the author, or null. See `editedStamp` in posts-feed.ts for the caveat. */
  editedAt: string | null;
  isEdited: boolean;
  /** The top-level comment this replies to, or null for a top-level comment. */
  parentId: string | null;
  /** Published replies (top-level comments only; 0 on a reply). */
  replyCount: number;
  /**
   * The replies the viewer can see, oldest first. Only on top-level
   * comments in the thread list; absent on a reply and in the
   * create/edit responses.
   */
  replies?: FeedComment[];
}

export interface CommentPage {
  items: FeedComment[];
  nextCursor: string | null;
}

function encodeCursor(row: { createdAt: Date; id: string }): string {
  return `${row.createdAt.toISOString()}_${row.id}`;
}

function decodeCursor(cursor: string): { createdAt: Date; id: string } | null {
  const idx = cursor.lastIndexOf("_");
  if (idx <= 0) return null;
  const iso = cursor.slice(0, idx);
  const id = cursor.slice(idx + 1);
  const d = new Date(iso);
  if (Number.isNaN(d.getTime()) || !id) return null;
  return { createdAt: d, id };
}

export interface ListCommentsOptions {
  postId: string;
  viewerId: string | null;
  cursor?: string | null;
  limit?: number;
  blockedIds?: string[];
}

/**
 * Newest-first thread. We deliberately order desc + reverse on the
 * client is NOT done — the composer sits at the top of the thread on
 * the card, so newest-first keeps a just-posted comment visible
 * without scrolling.
 */
export async function listComments(opts: ListCommentsOptions): Promise<CommentPage> {
  const limit = Math.min(50, Math.max(5, opts.limit ?? 20));

  // `notIn` alone would also drop comments whose author is gone.
  // Anonymous comments stay, for the same reason as anonymous posts.
  const notBlocked: Prisma.PostCommentWhereInput | null = opts.blockedIds?.length
    ? { OR: [{ authorId: null }, { authorId: { notIn: opts.blockedIds } }, { isAnonymous: true }] }
    : null;

  const where: Prisma.PostCommentWhereInput = {
    postId: opts.postId,
    status: "PUBLISHED",
    parentId: null,
    ...(notBlocked ? { AND: notBlocked } : {}),
  };

  const cursor = opts.cursor ? decodeCursor(opts.cursor) : null;
  if (cursor) {
    where.OR = [
      { createdAt: { lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, id: { lt: cursor.id } },
    ];
  }

  const rows = await prisma.postComment.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
  });

  const hasMore = rows.length > limit;
  const slice = hasMore ? rows.slice(0, limit) : rows;

  // Every visible reply under this page of comments, oldest first.
  const replyRows = slice.length
    ? await prisma.postComment.findMany({
        where: {
          parentId: { in: slice.map((c) => c.id) },
          status: "PUBLISHED",
          ...(notBlocked ? { AND: notBlocked } : {}),
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: 1000,
      })
    : [];

  // One query for the viewer's reactions across the page of comments and replies.
  const allIds = [...slice.map((c) => c.id), ...replyRows.map((c) => c.id)];
  const mine = new Map<string, ReactionType>(
    opts.viewerId && allIds.length
      ? (
          await prisma.postCommentReaction.findMany({
            where: { userId: opts.viewerId, commentId: { in: allIds } },
            select: { commentId: true, type: true },
          })
        ).map((x) => [x.commentId, x.type as ReactionType])
      : [],
  );

  const mask = await getMasker();
  const repliesBy = new Map<string, FeedComment[]>();
  for (const r of replyRows) {
    const list = repliesBy.get(r.parentId!) ?? [];
    list.push(toFeedComment(r, opts.viewerId, mine.get(r.id) ?? null, mask));
    repliesBy.set(r.parentId!, list);
  }
  return {
    items: slice.map<FeedComment>((c) => ({
      ...toFeedComment(c, opts.viewerId, mine.get(c.id) ?? null, mask),
      replies: repliesBy.get(c.id) ?? [],
    })),
    nextCursor: hasMore ? encodeCursor(slice[slice.length - 1]!) : null,
  };
}

/** Row -> thread shape, shared by the list and the edit response. */
function toFeedComment(
  c: {
    id: string;
    authorId: string | null;
    authorNameSnapshot: string;
    authorAvatarSnapshot: string | null;
    body: string;
    isAnonymous: boolean;
    likeCount: number;
    createdAt: Date;
    editedAt?: Date | null;
    parentId?: string | null;
    replyCount?: number;
  },
  viewerId: string | null,
  myReaction: ReactionType | null,
  mask: (s: string) => string,
): FeedComment {
  const editedAt = editedStamp(c.editedAt);
  // Anonymous comments never carry the real author (see toFeedPost).
  return {
    id: c.id,
    authorId: c.isAnonymous ? null : c.authorId,
    authorName: c.isAnonymous ? ANONYMOUS_NAME : c.authorNameSnapshot,
    authorAvatar: c.isAnonymous ? null : c.authorAvatarSnapshot,
    body: mask(c.body),
    isAnonymous: c.isAnonymous,
    likeCount: c.likeCount,
    liked: myReaction !== null,
    myReaction,
    isOwn: viewerId !== null && c.authorId === viewerId,
    createdAt: c.createdAt.toISOString(),
    editedAt,
    isEdited: editedAt !== null,
    parentId: c.parentId ?? null,
    replyCount: c.parentId ? 0 : (c.replyCount ?? 0),
  };
}

/**
 * What `Post.commentCount` counts: every published comment a reader can
 * see, replies included — so not a reply whose top-level comment a
 * moderator removed (it is hidden with it). Shared with recount.ts and
 * account deletion.
 */
export const COUNTED_POST_COMMENT: Prisma.PostCommentWhereInput = {
  status: "PUBLISHED",
  OR: [{ parentId: null }, { parent: { is: { status: "PUBLISHED" } } }],
};

/** Recount `Post.commentCount`. Exported for admin moderation. */
export async function recountPostComments(postId: string): Promise<number> {
  const commentCount = await prisma.postComment.count({ where: { postId, ...COUNTED_POST_COMMENT } });
  await prisma.post.update({ where: { id: postId }, data: { commentCount } }).catch(() => undefined);
  return commentCount;
}

/** PostComment.replyCount = published replies to that comment. Exported for admin moderation. */
export async function recountReplies(parentId: string | null | undefined): Promise<void> {
  if (!parentId) return;
  const replyCount = await prisma.postComment.count({ where: { parentId, status: "PUBLISHED" } });
  await prisma.postComment.update({ where: { id: parentId }, data: { replyCount } }).catch(() => undefined);
}

export interface CreateCommentInput {
  postId: string;
  authorId: string;
  body: string;
  isAnonymous?: boolean;
  /** Reply to this comment. A reply to a reply goes under its top-level comment. */
  parentId?: string | null;
}

export async function createComment(input: CreateCommentInput): Promise<FeedComment> {
  const body = input.body.trim();
  if (body.length < 1) throw new Error("Comment can't be empty.");
  if (body.length > COMMENT_BODY_MAX) {
    throw new Error(`Comment is too long (${body.length}/${COMMENT_BODY_MAX}).`);
  }

  const author = await prisma.user.findUnique({
    where: { id: input.authorId },
    select: { displayName: true, avatarUrl: true, isActive: true, bannedAt: true },
  });
  if (!author) throw new Error("User not found");
  if (!author.isActive) throw new Error("Account is deactivated.");
  if (author.bannedAt) throw new Error("Account is banned.");

  const post = await prisma.post.findUnique({
    where: { id: input.postId },
    select: { status: true, authorId: true, isAnonymous: true },
  });
  // Refusing here only for anonymous posts would reveal their author.
  if (!post || (!post.isAnonymous && (await isBlockedBy(post.authorId, input.authorId)))) throw new Error("Post not found");
  if (post.status !== "PUBLISHED") throw new Error("Post not available");

  // One level of replies: a reply to a reply is filed under the
  // top-level comment, and the parent must be on this post.
  let parentId: string | null = null;
  let replyTo: string | null = null;
  if (input.parentId) {
    const parent = await prisma.postComment.findFirst({
      where: { id: input.parentId, postId: input.postId, status: "PUBLISHED" },
      select: { id: true, parentId: true, authorId: true, isAnonymous: true },
    });
    // Same rule as the post: a comment's author who blocked you is "not
    // there", except on an anonymous comment, where refusing would say who wrote it.
    if (!parent || (!parent.isAnonymous && (await isBlockedBy(parent.authorId, input.authorId)))) {
      throw new Error("That comment is no longer there.");
    }
    parentId = parent.parentId ?? parent.id;
    replyTo = parent.authorId;
  }

  const comment = await prisma.postComment.create({
    data: {
      postId: input.postId,
      authorId: input.authorId,
      authorNameSnapshot: author.displayName,
      authorAvatarSnapshot: author.avatarUrl ?? null,
      body,
      isAnonymous: input.isAnonymous ?? false,
      parentId,
    },
  });
  // Recounted, never incremented, so the card's count can't drift.
  await recountPostComments(input.postId);
  await recountReplies(parentId);

  if (parentId) {
    // The comment's author hears about the reply (blocks and their
    // notification settings respected; an anonymous replier stays "Someone").
    await notifyCommentReply({
      to: replyTo,
      from: { id: input.authorId, name: author.displayName, isAnonymous: comment.isAnonymous },
      body,
      actionUrl: `/post/${input.postId}`,
    });
  } else if (post.authorId && post.authorId !== input.authorId) {
    await createUserNotification({
      userId: post.authorId,
      type: "POST_COMMENT",
      title: `${input.isAnonymous ? "Someone" : author.displayName} commented on your post`,
      body: body.slice(0, 120),
      actionUrl: `/post/${input.postId}`,
      email: { label: "See the comment", throttle: true },
    });
  }

  // Same projection as the list: banned words masked, anonymous redacted.
  return toFeedComment(comment, input.authorId, null, await getMasker());
}

/**
 * Author edits their own comment. Same rules as create (1-2000 chars
 * after trim). Refused for a comment moderation removed and for a
 * comment on a post that is no longer published. Returns the comment
 * in the thread's shape (banned words masked, viewer's reaction).
 *
 * Throws "Comment not found" (-> 404), "Not your comment" (-> 403),
 * and plain sentences (-> 400).
 */
export async function editComment(userId: string, commentId: string, rawBody: string): Promise<FeedComment> {
  const c = await prisma.postComment.findUnique({
    where: { id: commentId },
    include: { post: { select: { status: true } } },
  });
  if (!c) throw new Error("Comment not found");
  if (c.authorId !== userId) throw new Error("Not your comment");
  if (c.status !== "PUBLISHED") throw new Error("This comment was removed and can't be edited.");
  if (c.post.status !== "PUBLISHED") throw new Error("Post not available");

  const body = rawBody.trim();
  if (body.length < 1) throw new Error("Comment can't be empty.");
  if (body.length > COMMENT_BODY_MAX) {
    throw new Error(`Comment is too long (${body.length}/${COMMENT_BODY_MAX}).`);
  }

  const author = await prisma.user.findUnique({
    where: { id: userId },
    select: { isActive: true, bannedAt: true },
  });
  if (!author) throw new Error("User not found");
  if (!author.isActive) throw new Error("Account is deactivated.");
  if (author.bannedAt) throw new Error("Account is banned.");

  // Unchanged text is a no-op, so it doesn't pick up an "edited" label.
  if (c.body !== body) await keepOriginalWords("POST_COMMENT", [c], "edited");
  const row =
    c.body === body ? c : await prisma.postComment.update({ where: { id: commentId }, data: { body, editedAt: new Date() } });
  const mine = await prisma.postCommentReaction.findUnique({
    where: { commentId_userId: { commentId, userId } },
    select: { type: true },
  });
  return toFeedComment(row, userId, (mine?.type as ReactionType | undefined) ?? null, await getMasker());
}

/**
 * Author-initiated comment delete. Verifies ownership, removes the
 * row (its replies go with it by cascade) and recounts the post's
 * commentCount and, for a reply, its parent's replyCount.
 */
export async function deleteComment(userId: string, commentId: string): Promise<void> {
  const c = await prisma.postComment.findUnique({
    where: { id: commentId },
    select: { authorId: true, postId: true, parentId: true },
  });
  if (!c) throw new Error("Comment not found");
  if (c.authorId !== userId) throw new Error("Not your comment");
  // Deleting a comment takes its replies with it (cascade), so what they
  // said is kept for any open report too.
  const going = await prisma.postComment.findMany({ where: { OR: [{ id: commentId }, { parentId: commentId }] } });
  await keepOriginalWords("POST_COMMENT", going, "deleted");

  await prisma.postComment.delete({ where: { id: commentId } });
  // Recounted rather than decremented: a removed comment, or the
  // replies that went with it, can't push either counter wrong.
  await recountPostComments(c.postId);
  await recountReplies(c.parentId);
}

/**
 * Leave, change or take back a reaction on a post comment.
 *
 * `PostComment.likeCount` has been in the schema since long before
 * anything wrote it. This is what finally fills it in.
 */
export async function togglePostCommentReaction(
  commentId: string,
  userId: string,
  rawType?: unknown,
): Promise<{ liked: boolean; likeCount: number; myReaction: ReactionType | null }> {
  const comment = await prisma.postComment.findFirst({
    where: { id: commentId, status: "PUBLISHED" },
    select: { id: true },
  });
  if (!comment) throw new Error("Comment not found");

  const key = { commentId_userId: { commentId, userId } };
  const existing = await prisma.postCommentReaction.findUnique({ where: key, select: { type: true } });
  const outcome = reactionOutcome((existing?.type as ReactionType) ?? null, rawType);

  if (outcome.kind === "removed") await prisma.postCommentReaction.delete({ where: key });
  else if (outcome.kind === "changed")
    await prisma.postCommentReaction.update({ where: key, data: { type: outcome.type } });
  else await prisma.postCommentReaction.create({ data: { commentId, userId, type: outcome.type } });

  // Recounted, never incremented.
  const likeCount = await prisma.postCommentReaction.count({ where: { commentId } });
  await prisma.postComment.update({ where: { id: commentId }, data: { likeCount } });

  return commentReactionResult(outcome, likeCount);
}
