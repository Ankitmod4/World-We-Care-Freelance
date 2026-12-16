/**
 * User-facing notification system. Powers the /notifications page and
 * the sidebar bell. Creation helpers are best-effort (never throw
 * into the caller's transaction).
 */

import type { Prisma, UserNotifType } from "@prisma/client";
import { getMasker } from "./banned-words";
import { isBlockedBy } from "./blocks";
import { prisma } from "./db";
import { sendPushToUsers } from "./push";
import { wantedBy } from "./notification-prefs";
import { emailNotice } from "./member-emails";

/**
 * Also email the notification (src/lib/member-emails.ts), to members
 * whose settings allow email for its group (notification-prefs.ts).
 */
export interface NoticeEmail {
  /** The button's words, e.g. "See the class". */
  label: string;
  /**
   * For chatty kinds (comments, replies, confession activity): at most
   * one email per member per thread an hour. `true` uses the link as
   * the thread; a string names it.
   */
  throttle?: boolean | string;
}

function emailFor(
  userIds: string[],
  n: { type: UserNotifType; title: string; body?: string | null; actionUrl?: string | null },
  email: NoticeEmail,
): void {
  const throttle = email.throttle === true ? `${n.type}:${n.actionUrl ?? ""}` : email.throttle || undefined;
  emailNotice(userIds, { type: n.type, title: n.title, body: n.body, actionUrl: n.actionUrl, actionLabel: email.label, throttle });
}

/**
 * Mirror a freshly written notification to the members' phones.
 * Fire-and-forget: the caller never waits on Expo, and sendPushToUsers
 * never throws. A direct message has no row here: it pushes on its own
 * (lib/dm), because the Messages count already shows it.
 */
function pushFor(
  userIds: string[],
  n: { type: UserNotifType; title: string; body?: string | null; actionUrl?: string | null },
): void {
  // Members can mute a group of pushes (src/lib/notification-prefs.ts);
  // the row above is kept either way.
  void wantedBy(userIds, n.type, "push")
    .then((ids) =>
      sendPushToUsers(ids, {
        title: n.title,
        body: n.body ?? null,
        data: { url: n.actionUrl ?? null },
      }),
    )
    .catch(() => undefined);
}

/** Banned words are starred out here too: these quote what people write. */
async function masked<T extends { title: string; body?: string | null }>(n: T): Promise<T> {
  const mask = await getMasker();
  return { ...n, title: mask(n.title), body: n.body ? mask(n.body) : n.body };
}

/**
 * "Sam replied to your comment", unless it's your own or you blocked them.
 * Emailed too when the member turned on Social emails, at most once an
 * hour per thread.
 */
export async function notifyCommentReply(input: {
  to: string | null;
  from: { id: string; name: string; isAnonymous: boolean };
  body: string;
  actionUrl: string;
}): Promise<void> {
  if (!input.to || input.to === input.from.id || (await isBlockedBy(input.to, input.from.id))) return;
  await createUserNotification({
    userId: input.to,
    type: "COMMENT_REPLY",
    title: `${input.from.isAnonymous ? "Someone" : input.from.name} replied to your comment`,
    body: input.body.slice(0, 120),
    actionUrl: input.actionUrl,
    email: { label: "See the reply", throttle: true },
  });
}

/** Hours between two "people are supporting your confession" notices for one confession. */
const CONFESSION_SUPPORT_GAP_HOURS = 4;

/**
 * Someone reacted to a confession: tell its author, but only once every
 * few hours per confession, and never who (a confession's readers stay
 * unnamed to its author, whether or not it was posted anonymously).
 * Best effort: never throws into the reaction.
 */
export async function notifyConfessionSupport(confessionId: string, byUserId: string): Promise<void> {
  try {
    const c = await prisma.confession.findUnique({
      where: { id: confessionId },
      select: { authorId: true, status: true, supportCount: true },
    });
    if (!c?.authorId || c.authorId === byUserId || c.status !== "APPROVED") return;
    if (await isBlockedBy(c.authorId, byUserId)) return;
    const actionUrl = `/confessions/${confessionId}`;
    const title = "People are supporting your confession";
    const recent = await prisma.userNotification.findFirst({
      where: {
        userId: c.authorId,
        type: "CONFESSION_UPDATE",
        actionUrl,
        title,
        createdAt: { gt: new Date(Date.now() - CONFESSION_SUPPORT_GAP_HOURS * 3600_000) },
      },
      select: { id: true },
    });
    if (recent) return;
    const n = c.supportCount;
    await createUserNotification({
      userId: c.authorId,
      type: "CONFESSION_UPDATE",
      title,
      body: n > 1 ? `${n} people have reacted to it so far.` : "Someone reacted to it.",
      actionUrl,
      email: { label: "See your confession", throttle: true },
    });
  } catch (err) {
    console.warn("[notifications] confession support failed:", err);
  }
}

export async function createUserNotification(raw: {
  userId: string;
  type: UserNotifType;
  title: string;
  body?: string | null;
  actionUrl?: string | null;
  /** Also email it (to members whose settings allow it). */
  email?: NoticeEmail;
}): Promise<void> {
  if (!raw.userId) return;
  const input = await masked(raw);
  try {
    await prisma.userNotification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body ?? null,
        actionUrl: input.actionUrl ?? null,
      },
    });
  } catch (err) {
    console.warn("[notifications] create failed:", err);
    return;
  }
  pushFor([input.userId], input);
  if (raw.email) emailFor([input.userId], raw, raw.email);
}

export async function createManyUserNotifications(
  userIds: string[],
  raw: {
    type: UserNotifType;
    title: string;
    body?: string | null;
    actionUrl?: string | null;
    /** Also email it (to members whose settings allow it). */
    email?: NoticeEmail;
  },
): Promise<void> {
  const unique = [...new Set(userIds)].filter(Boolean);
  if (!unique.length) return;
  const base = await masked(raw);
  try {
    await prisma.userNotification.createMany({
      data: unique.map((userId) => ({
        userId,
        type: base.type,
        title: base.title,
        body: base.body ?? null,
        actionUrl: base.actionUrl ?? null,
      })),
    });
  } catch (err) {
    console.warn("[notifications] createMany failed:", err);
    return;
  }
  pushFor(unique, base);
  if (raw.email) emailFor(unique, raw, raw.email);
}

export async function unreadCount(userId: string): Promise<number> {
  return prisma.userNotification.count({ where: { userId, isRead: false } });
}

export interface NotificationDto {
  id: string;
  type: UserNotifType;
  title: string;
  body: string | null;
  actionUrl: string | null;
  isRead: boolean;
  createdAt: string;
}

export async function listNotifications(
  userId: string,
  opts: { cursor?: string | null; limit?: number },
): Promise<{ items: NotificationDto[]; nextCursor: string | null; unread: number }> {
  const limit = Math.min(50, Math.max(10, opts.limit ?? 25));
  const where: Prisma.UserNotificationWhereInput = { userId };
  if (opts.cursor) {
    const idx = opts.cursor.lastIndexOf("_");
    const iso = opts.cursor.slice(0, idx);
    const id = opts.cursor.slice(idx + 1);
    const d = new Date(iso);
    if (!Number.isNaN(d.getTime()) && id) {
      where.OR = [{ createdAt: { lt: d } }, { createdAt: d, id: { lt: id } }];
    }
  }
  const rows = await prisma.userNotification.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
  });
  const hasMore = rows.length > limit;
  const slice = hasMore ? rows.slice(0, limit) : rows;
  const last = slice[slice.length - 1];
  const unread = await unreadCount(userId);
  return {
    items: slice.map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      body: n.body,
      actionUrl: n.actionUrl,
      isRead: n.isRead,
      createdAt: n.createdAt.toISOString(),
    })),
    nextCursor: hasMore && last ? `${last.createdAt.toISOString()}_${last.id}` : null,
    unread,
  };
}

export async function markNotificationsRead(userId: string, ids?: string[]): Promise<void> {
  await prisma.userNotification.updateMany({
    where: { userId, isRead: false, ...(ids && ids.length ? { id: { in: ids } } : {}) },
    data: { isRead: true },
  });
}
