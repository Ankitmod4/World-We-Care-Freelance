/**
 * Unusual activity (module 7: "monitor suspicious activities";
 * docs/features/activity-monitor.md).
 *
 * Every hour, and when an admin presses "Check now", we look at recent
 * activity and flag members whose behaviour looks unusual. Nothing is
 * done to the member automatically: the list is for the team to look
 * at, and they act from the member's page (warn, suspend, ban).
 *
 * Signals (window, threshold, weight):
 *   REPORTED      7 days, content reported by 3+ different members      3 (+1 per 3 more)
 *   BLOCKED       7 days, blocked by 3+ different members                2
 *   STRANGERS     24 hours, started 10+ new conversations                2
 *   NEW_AND_BUSY  account under 3 days old, 20+ posts and comments       1
 *   BANNED_WORDS  7 days, 3+ confessions or help requests held for words 2
 *   REFUNDS       30 days, 2+ of their donations refunded or disputed    2
 *   QUICK_PAYOUT  30 days, asked for a payout within 14 days of joining  3
 *
 * One ActivityFlag per member. A REVIEWED flag stays reviewed while its
 * score doesn't go up; if it does, it reopens and the team is told
 * again. Flags whose signals have all gone quiet are deleted, unless an
 * admin reviewed them (the note is kept).
 */

import type { ActivityFlagStatus, Prisma } from "@prisma/client";
import { prisma } from "./db";
import { createForAdminsAllowed } from "./admin-notifications";
import { logAdminAction } from "./admin-action-log";

export type ActivitySignalKind =
  | "REPORTED"
  | "BLOCKED"
  | "STRANGERS"
  | "NEW_AND_BUSY"
  | "BANNED_WORDS"
  | "REFUNDS"
  | "QUICK_PAYOUT";

export interface ActivitySignal {
  kind: ActivitySignalKind;
  /** How many (reporters, blockers, conversations, posts, held items, refunds, payouts). */
  count: number;
  weight: number;
}

const HOUR = 3600_000;
const DAY = 24 * HOUR;

export const ACTIVITY_RULES = {
  REPORTED: { windowDays: 7, min: 3, weight: 3 },
  BLOCKED: { windowDays: 7, min: 3, weight: 2 },
  STRANGERS: { windowDays: 1, min: 10, weight: 2 },
  NEW_AND_BUSY: { accountDays: 3, min: 20, weight: 1 },
  BANNED_WORDS: { windowDays: 7, min: 3, weight: 2 },
  REFUNDS: { windowDays: 30, min: 2, weight: 2 },
  QUICK_PAYOUT: { windowDays: 30, accountDays: 14, min: 1, weight: 3 },
} as const;

const CAP = 5000;

function bump(map: Map<string, Set<string>>, user: string | null | undefined, who: string | null | undefined) {
  if (!user || !who || user === who) return;
  let s = map.get(user);
  if (!s) map.set(user, (s = new Set()));
  s.add(who);
}

function add(map: Map<string, number>, user: string | null | undefined, n = 1) {
  if (!user) return;
  map.set(user, (map.get(user) ?? 0) + n);
}

/** Work out every member's signals right now. */
export async function computeSignals(now = new Date()): Promise<Map<string, ActivitySignal[]>> {
  const since = (days: number) => new Date(now.getTime() - days * DAY);
  const r = ACTIVITY_RULES;

  // ── REPORTED: different members reporting their content ──
  const reporters = new Map<string, Set<string>>();
  const [postReports, confReports, commentReports, chatReports, aidReports] = await Promise.all([
    prisma.postReport.findMany({
      where: { createdAt: { gte: since(r.REPORTED.windowDays) } },
      select: { reporterId: true, commentId: true, post: { select: { authorId: true } } },
      take: CAP,
    }),
    prisma.confessionReport.findMany({
      where: { createdAt: { gte: since(r.REPORTED.windowDays) } },
      select: { reporterId: true, authorId: true },
      take: CAP,
    }),
    prisma.contentCommentReport.findMany({
      where: { createdAt: { gte: since(r.REPORTED.windowDays) } },
      select: { reporterId: true, reportedUserId: true },
      take: CAP,
    }),
    prisma.chatMessageReport.findMany({
      where: { createdAt: { gte: since(r.REPORTED.windowDays) } },
      select: { reporterId: true, messageId: true },
      take: CAP,
    }),
    prisma.aidReport.findMany({
      where: { createdAt: { gte: since(r.REPORTED.windowDays) } },
      select: { reporterId: true, request: { select: { authorId: true } } },
      take: CAP,
    }),
  ]);
  const commentIds = postReports.map((p) => p.commentId).filter((v): v is string => !!v);
  const [comments, chatMessages] = await Promise.all([
    commentIds.length
      ? prisma.postComment.findMany({ where: { id: { in: commentIds } }, select: { id: true, authorId: true } })
      : Promise.resolve([]),
    chatReports.length
      ? prisma.chatMessage.findMany({ where: { id: { in: chatReports.map((c) => c.messageId) } }, select: { id: true, authorId: true } })
      : Promise.resolve([]),
  ]);
  const commentAuthor = new Map(comments.map((c) => [c.id, c.authorId]));
  const chatAuthor = new Map(chatMessages.map((c) => [c.id, c.authorId]));
  for (const p of postReports) bump(reporters, p.commentId ? commentAuthor.get(p.commentId) : p.post.authorId, p.reporterId);
  for (const c of confReports) bump(reporters, c.authorId, c.reporterId);
  for (const c of commentReports) bump(reporters, c.reportedUserId, c.reporterId);
  for (const c of chatReports) bump(reporters, chatAuthor.get(c.messageId), c.reporterId);
  for (const a of aidReports) bump(reporters, a.request.authorId, a.reporterId);

  // ── BLOCKED ──
  const blocks = await prisma.userBlock.findMany({
    where: { createdAt: { gte: since(r.BLOCKED.windowDays) } },
    select: { blockerId: true, blockedId: true },
    take: CAP,
  });
  const blockers = new Map<string, Set<string>>();
  for (const b of blocks) bump(blockers, b.blockedId, b.blockerId);

  // ── STRANGERS: messages in conversations that are themselves new ──
  const dms = await prisma.directMessage.findMany({
    where: { createdAt: { gte: since(r.STRANGERS.windowDays) }, conversation: { createdAt: { gte: since(r.STRANGERS.windowDays) } } },
    select: { senderId: true, conversationId: true },
    orderBy: { createdAt: "asc" },
    take: CAP * 4,
  });
  // The first sender in each new conversation is the one who started it.
  const starter = new Map<string, string>();
  for (const m of dms) if (!starter.has(m.conversationId)) starter.set(m.conversationId, m.senderId);
  const started = new Map<string, number>();
  for (const s of starter.values()) add(started, s);

  // ── NEW_AND_BUSY ──
  const newcomers = await prisma.user.findMany({
    where: { createdAt: { gte: since(r.NEW_AND_BUSY.accountDays) } },
    select: { id: true },
    take: CAP,
  });
  const busy = new Map<string, number>();
  if (newcomers.length) {
    const ids = newcomers.map((u) => u.id);
    const [posts, postComments] = await Promise.all([
      prisma.post.groupBy({ by: ["authorId"], where: { authorId: { in: ids } }, _count: { _all: true } }),
      prisma.postComment.groupBy({ by: ["authorId"], where: { authorId: { in: ids } }, _count: { _all: true } }),
    ]);
    for (const p of posts) add(busy, p.authorId, p._count._all);
    for (const c of postComments) add(busy, c.authorId, c._count._all);
  }

  // ── BANNED_WORDS: held for a word on the list ──
  const held = new Map<string, number>();
  const [heldConf, heldAid] = await Promise.all([
    prisma.confession.groupBy({
      by: ["authorId"],
      where: { heldReason: "WORDS", createdAt: { gte: since(r.BANNED_WORDS.windowDays) } },
      _count: { _all: true },
    }),
    prisma.aidRequest.groupBy({
      by: ["authorId"],
      where: { heldReason: "WORDS", createdAt: { gte: since(r.BANNED_WORDS.windowDays) } },
      _count: { _all: true },
    }),
  ]);
  for (const h of heldConf) add(held, h.authorId, h._count._all);
  for (const h of heldAid) add(held, h.authorId, h._count._all);

  // ── REFUNDS: their own donations refunded or disputed ──
  const refunds = await prisma.donation.groupBy({
    by: ["donorUserId"],
    where: { status: { in: ["REFUNDED", "DISPUTED"] }, createdAt: { gte: since(r.REFUNDS.windowDays) } },
    _count: { _all: true },
  });

  // ── QUICK_PAYOUT ──
  const payouts = await prisma.payout.findMany({
    where: { requestedAt: { gte: since(r.QUICK_PAYOUT.windowDays) } },
    select: { userId: true, requestedAt: true },
    take: CAP,
  });
  const joined = payouts.length
    ? new Map(
        (await prisma.user.findMany({ where: { id: { in: [...new Set(payouts.map((p) => p.userId))] } }, select: { id: true, createdAt: true } }))
          .map((u) => [u.id, u.createdAt]),
      )
    : new Map<string, Date>();
  const quick = new Map<string, number>();
  for (const p of payouts) {
    const at = joined.get(p.userId);
    if (at && p.requestedAt.getTime() - at.getTime() < r.QUICK_PAYOUT.accountDays * DAY) add(quick, p.userId);
  }

  // ── put it together ──
  const out = new Map<string, ActivitySignal[]>();
  const push = (userId: string | null | undefined, kind: ActivitySignalKind, count: number, weight: number) => {
    if (!userId) return;
    const list = out.get(userId) ?? [];
    list.push({ kind, count, weight });
    out.set(userId, list);
  };
  for (const [u, s] of reporters) {
    if (s.size >= r.REPORTED.min) push(u, "REPORTED", s.size, r.REPORTED.weight + Math.floor((s.size - r.REPORTED.min) / 3));
  }
  for (const [u, s] of blockers) if (s.size >= r.BLOCKED.min) push(u, "BLOCKED", s.size, r.BLOCKED.weight);
  for (const [u, n] of started) if (n >= r.STRANGERS.min) push(u, "STRANGERS", n, r.STRANGERS.weight);
  for (const [u, n] of busy) if (n >= r.NEW_AND_BUSY.min) push(u, "NEW_AND_BUSY", n, r.NEW_AND_BUSY.weight);
  for (const [u, n] of held) if (n >= r.BANNED_WORDS.min) push(u, "BANNED_WORDS", n, r.BANNED_WORDS.weight);
  for (const f of refunds) if (f._count._all >= r.REFUNDS.min) push(f.donorUserId, "REFUNDS", f._count._all, r.REFUNDS.weight);
  for (const [u, n] of quick) if (n >= r.QUICK_PAYOUT.min) push(u, "QUICK_PAYOUT", n, r.QUICK_PAYOUT.weight);
  return out;
}

const score = (signals: ActivitySignal[]) => signals.reduce((t, s) => t + s.weight, 0);

/** Recompute, update the flags, and tell the team about new or worse ones. Returns counts. */
export async function scanActivity(now = new Date()): Promise<{ flagged: number; newlyOpen: number; cleared: number }> {
  const signals = await computeSignals(now);
  // Banned members are already dealt with.
  const users = signals.size
    ? await prisma.user.findMany({ where: { id: { in: [...signals.keys()] }, bannedAt: null }, select: { id: true } })
    : [];
  const live = new Set(users.map((u) => u.id));
  const existing = await prisma.activityFlag.findMany({
    select: { id: true, userId: true, status: true, score: true, scoreAtReview: true },
  });
  const byUser = new Map(existing.map((f) => [f.userId, f]));
  let newlyOpen = 0;

  for (const userId of live) {
    const list = signals.get(userId)!;
    const s = score(list);
    const prev = byUser.get(userId);
    const json = list as unknown as Prisma.InputJsonValue;
    if (!prev) {
      await prisma.activityFlag.create({ data: { userId, score: s, signals: json, firstSeenAt: now, lastSeenAt: now } });
      newlyOpen += 1;
    } else {
      // A reviewed flag reopens only when things got worse since the review.
      const reopen = prev.status === "REVIEWED" && s > (prev.scoreAtReview ?? 0);
      await prisma.activityFlag.update({
        where: { id: prev.id },
        data: { score: s, signals: json, lastSeenAt: now, ...(reopen ? { status: "OPEN" as ActivityFlagStatus } : {}) },
      });
      if (reopen) newlyOpen += 1;
    }
  }

  // Gone quiet: drop open flags; keep reviewed ones (their notes) but zero them.
  const quiet = existing.filter((f) => !live.has(f.userId));
  const dropIds = quiet.filter((f) => f.status === "OPEN").map((f) => f.id);
  if (dropIds.length) await prisma.activityFlag.deleteMany({ where: { id: { in: dropIds } } });
  const keepIds = quiet.filter((f) => f.status === "REVIEWED").map((f) => f.id);
  if (keepIds.length) await prisma.activityFlag.updateMany({ where: { id: { in: keepIds } }, data: { score: 0, signals: [] } });

  if (newlyOpen > 0) {
    await createForAdminsAllowed("members.manage", {
      type: "SUSPICIOUS_ACTIVITY",
      title: newlyOpen === 1 ? "A member's activity looks unusual" : `${newlyOpen} members' activity looks unusual`,
      message: "Many reports or blocks, messages to strangers, refunds or a quick payout. Take a look.",
      actionUrl: "/admin/activity",
    }).catch(() => undefined);
  }
  lastScan = now.getTime();
  return { flagged: live.size, newlyOpen, cleared: dropIds.length };
}

let lastScan = 0;

/** For the hourly loop: at most once an hour per process. */
export async function maybeScanActivity(): Promise<void> {
  if (Date.now() - lastScan < HOUR - 60_000) return;
  lastScan = Date.now();
  await scanActivity();
}

/* ── admin ───────────────────────────────────────────────────── */

export interface ActivityFlagDto {
  id: string;
  user: {
    id: string;
    displayName: string;
    email: string;
    avatarUrl: string | null;
    createdAt: string;
    lastLoginAt: string | null;
    isActive: boolean;
    suspendedUntil: string | null;
  };
  score: number;
  signals: ActivitySignal[];
  status: ActivityFlagStatus;
  firstSeenAt: string;
  lastSeenAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
  reviewNote: string | null;
}

export async function listActivityFlags(q: { status?: unknown; page?: unknown; userId?: unknown }) {
  const status: ActivityFlagStatus | "ALL" = q.status === "REVIEWED" || q.status === "ALL" ? q.status : "OPEN";
  const page = Math.max(1, Math.min(500, Number(q.page) || 1));
  const perPage = 30;
  const userId = typeof q.userId === "string" && q.userId ? q.userId : null;
  const where: Prisma.ActivityFlagWhereInput = userId ? { userId } : status === "ALL" ? {} : { status };
  const [rows, total, open, reviewed] = await Promise.all([
    prisma.activityFlag.findMany({
      where,
      orderBy: [{ score: "desc" }, { lastSeenAt: "desc" }],
      skip: (page - 1) * perPage,
      take: perPage,
      include: {
        user: {
          select: {
            id: true, displayName: true, email: true, avatarUrl: true, createdAt: true, lastLoginAt: true,
            isActive: true, suspendedUntil: true,
          },
        },
      },
    }),
    prisma.activityFlag.count({ where }),
    prisma.activityFlag.count({ where: { status: "OPEN" } }),
    prisma.activityFlag.count({ where: { status: "REVIEWED" } }),
  ]);
  const reviewerIds = [...new Set(rows.map((r) => r.reviewedById).filter((v): v is string => !!v))];
  const reviewers = reviewerIds.length
    ? await prisma.adminUser.findMany({ where: { id: { in: reviewerIds } }, select: { id: true, displayName: true } })
    : [];
  const names = new Map(reviewers.map((a) => [a.id, a.displayName]));
  const items: ActivityFlagDto[] = rows.map((r) => ({
    id: r.id,
    user: {
      id: r.user.id,
      displayName: r.user.displayName,
      email: r.user.email,
      avatarUrl: r.user.avatarUrl,
      createdAt: r.user.createdAt.toISOString(),
      lastLoginAt: r.user.lastLoginAt?.toISOString() ?? null,
      isActive: r.user.isActive,
      suspendedUntil: r.user.suspendedUntil && r.user.suspendedUntil > new Date() ? r.user.suspendedUntil.toISOString() : null,
    },
    score: r.score,
    signals: Array.isArray(r.signals) ? (r.signals as unknown as ActivitySignal[]) : [],
    status: r.status,
    firstSeenAt: r.firstSeenAt.toISOString(),
    lastSeenAt: r.lastSeenAt.toISOString(),
    reviewedAt: r.reviewedAt?.toISOString() ?? null,
    reviewedBy: r.reviewedById ? (names.get(r.reviewedById) ?? "Deleted admin") : null,
    reviewNote: r.reviewNote,
  }));
  return {
    status,
    counts: { OPEN: open, REVIEWED: reviewed },
    total,
    page,
    perPage,
    lastScanAt: lastScan ? new Date(lastScan).toISOString() : null,
    rules: ACTIVITY_RULES,
    items,
  };
}

export class ActivityError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

/** "Looked at it": closes the flag until the score goes higher. Or reopen it. */
export async function reviewActivityFlag(admin: { id: string }, id: string, action: unknown, rawNote: unknown) {
  const f = await prisma.activityFlag.findUnique({ where: { id } });
  if (!f) throw new ActivityError("That flag isn't there any more.", 404);
  const note = typeof rawNote === "string" ? rawNote.trim().slice(0, 1000) : "";
  if (action === "review") {
    await prisma.activityFlag.update({
      where: { id },
      data: { status: "REVIEWED", reviewedAt: new Date(), reviewedById: admin.id, reviewNote: note || null, scoreAtReview: f.score },
    });
    await logAdminAction({
      adminId: admin.id,
      action: "ACTIVITY_REVIEWED",
      targetUserId: f.userId,
      reason: note || undefined,
      meta: { flagId: id, score: f.score },
    });
  } else if (action === "reopen") {
    await prisma.activityFlag.update({ where: { id }, data: { status: "OPEN" } });
  } else {
    throw new ActivityError("Choose review or reopen.");
  }
  return { ok: true as const };
}

/** For the member's page in the admin: their current flag, if any. */
export async function activityFlagFor(userId: string) {
  const f = await prisma.activityFlag.findUnique({ where: { userId } });
  if (!f) return null;
  return {
    id: f.id,
    score: f.score,
    status: f.status,
    signals: Array.isArray(f.signals) ? (f.signals as unknown as ActivitySignal[]) : [],
    lastSeenAt: f.lastSeenAt.toISOString(),
  };
}
