/**
 * Reports on confessions and their comments.
 *
 * THE WALL'S OWN QUEUE (ConfessionReport), handled by Confession
 * Moderators on /admin/confessions — not the shared comment-report
 * queue, which needs community-moderation rights and holds everything
 * else on the site.
 *
 * Same contract as every other report here:
 *   • one OPEN report per member per thing (unique reporterId+openKey);
 *     a second tap answers { duplicate: true };
 *   • closing clears openKey, so they can report it again later;
 *   • the reporter is told the outcome (tellReporters).
 *
 * `snapshot` keeps the words as they were. `authorId` is stored for the
 * reveal action and is NEVER returned by anything in this file.
 */

import type { ConfessionReportTarget, ReportReason } from "@prisma/client";
import { ReportStatus } from "@prisma/client";
import { prisma } from "./db";
import { createForAdminsAllowed } from "./admin-notifications";
import { tellReporters } from "./report-outcome";

export class ConfessionReportError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const REASON_LABEL: Record<ReportReason, string> = {
  SPAM: "spam",
  HARASSMENT: "harassment",
  HATE_SPEECH: "hate speech",
  SELF_HARM: "self-harm",
  ADULT_CONTENT: "adult content",
  MISINFORMATION: "misinformation",
  OFF_TOPIC: "off-topic",
  OTHER: "other",
};

/** File a report from a member. */
export async function fileConfessionReport(input: {
  reporterId: string;
  targetType: ConfessionReportTarget;
  targetId: string;
  reason: ReportReason;
  notes?: string;
}): Promise<{ ok: true; id: string; duplicate: boolean }> {
  let confessionId: string;
  let authorId: string;
  let isAnonymous: boolean;
  let snapshot: string;

  if (input.targetType === "CONFESSION") {
    const c = await prisma.confession.findUnique({
      where: { id: input.targetId },
      select: { id: true, status: true, authorId: true, isAnonymous: true, body: true },
    });
    if (!c || c.status !== "APPROVED") throw new ConfessionReportError("Confession not found", 404);
    ({ id: confessionId, authorId, isAnonymous, body: snapshot } = c);
  } else {
    const c = await prisma.confessionComment.findUnique({
      where: { id: input.targetId },
      select: { confessionId: true, authorId: true, isAnonymous: true, body: true, removedAt: true, confession: { select: { status: true } } },
    });
    if (!c || c.removedAt || c.confession.status !== "APPROVED") throw new ConfessionReportError("Comment not found", 404);
    ({ confessionId, authorId, isAnonymous, body: snapshot } = c);
  }
  if (authorId === input.reporterId) throw new ConfessionReportError("You can't report your own post", 400);

  const openKey = `${input.targetType}:${input.targetId}`;
  const existing = await prisma.confessionReport.findFirst({
    where: { reporterId: input.reporterId, openKey, status: ReportStatus.OPEN },
    select: { id: true },
  });
  if (existing) return { ok: true, id: existing.id, duplicate: true };

  let id: string;
  try {
    id = (
      await prisma.confessionReport.create({
        data: {
          targetType: input.targetType,
          targetId: input.targetId,
          confessionId,
          reporterId: input.reporterId,
          reason: input.reason,
          notes: input.notes?.trim().slice(0, 2000) || null,
          openKey,
          snapshot,
          authorId,
          isAnonymous,
        },
        select: { id: true },
      })
    ).id;
  } catch (err) {
    // A double tap got past the lookup; the first one won.
    if ((err as { code?: string })?.code === "P2002") {
      const first = await prisma.confessionReport.findFirst({
        where: { reporterId: input.reporterId, openKey, status: ReportStatus.OPEN },
        select: { id: true },
      });
      if (first) return { ok: true, id: first.id, duplicate: true };
    }
    throw err;
  }

  const what = input.targetType === "CONFESSION" ? "A confession" : "A comment on a confession";
  const words = snapshot.replace(/\s+/g, " ").trim();
  await createForAdminsAllowed("confessions.moderate", {
    type: "CONFESSION_REPORTED",
    title: `${what} was reported (${REASON_LABEL[input.reason]})`,
    message: `"${words.slice(0, 80)}${words.length > 80 ? "…" : ""}"`,
    actionUrl: `/admin/confessions/${confessionId}`,
  });
  return { ok: true, id, duplicate: false };
}

/**
 * Close every open report on one thing, after a moderator took it down.
 * Each reporter hears that action was taken. Returns how many closed.
 */
export async function closeOpenReportsOn(
  adminId: string,
  targetType: ConfessionReportTarget,
  targetId: string,
  resolution: string | null,
): Promise<number> {
  const where = { targetType, targetId, status: ReportStatus.OPEN };
  const open = await prisma.confessionReport.findMany({ where, select: { reporterId: true } });
  if (!open.length) return 0;
  const { count } = await prisma.confessionReport.updateMany({
    where,
    data: { status: ReportStatus.RESOLVED, resolvedById: adminId, resolvedAt: new Date(), resolution, openKey: null },
  });
  await tellReporters(open.map((r) => r.reporterId), "acted");
  return count;
}

/* ── the moderators' queue ─────────────────────────────────────── */

export type ReportTargetState = "LIVE" | "WAITING" | "TAKEN_DOWN" | "DELETED";

export interface ConfessionReportRow {
  id: string;
  targetType: ConfessionReportTarget;
  targetId: string;
  confessionId: string;
  reason: ReportReason;
  notes: string | null;
  status: ReportStatus;
  reporterId: string | null;
  reporterName: string | null;
  /** The words when reported. */
  snapshot: string;
  isAnonymous: boolean;
  /** Where the reported thing stands now. */
  targetState: ReportTargetState;
  createdAt: string;
  resolvedAt: string | null;
  resolvedByName: string | null;
  resolution: string | null;
  /**
   * The author's record on the wall, so repeat offenders stand out. Counts
   * only: it never says who they are. Null when the author is unknown.
   */
  authorHistory: AuthorHistory | null;
}

export interface AuthorHistory {
  /** Confessions taken down or turned down by a moderator. */
  removedConfessions: number;
  /** Comments taken down by a moderator. */
  removedComments: number;
  /** Reports about them that moderators upheld. */
  upheldReports: number;
  blocked: boolean;
  suspended: boolean;
}

/** Three or more strikes reads as a repeat offender. */
export function isRepeatOffender(h: AuthorHistory | null): boolean {
  return !!h && h.removedConfessions + h.removedComments + h.upheldReports >= 3;
}

async function authorHistories(authorIds: string[]): Promise<Map<string, AuthorHistory>> {
  const out = new Map<string, AuthorHistory>();
  if (!authorIds.length) return out;
  const [confs, comments, upheld, users] = await Promise.all([
    prisma.confession.groupBy({ by: ["authorId"], where: { authorId: { in: authorIds }, status: { in: ["REMOVED", "REJECTED"] } }, _count: { _all: true } }),
    prisma.confessionComment.groupBy({ by: ["authorId"], where: { authorId: { in: authorIds }, removedBy: { not: null } }, _count: { _all: true } }),
    prisma.confessionReport.groupBy({ by: ["authorId"], where: { authorId: { in: authorIds }, status: ReportStatus.RESOLVED }, _count: { _all: true } }),
    prisma.user.findMany({ where: { id: { in: authorIds } }, select: { id: true, confessionsBlockedAt: true, suspendedUntil: true } }),
  ]);
  const now = new Date();
  for (const u of users) {
    out.set(u.id, {
      removedConfessions: confs.find((c) => c.authorId === u.id)?._count._all ?? 0,
      removedComments: comments.find((c) => c.authorId === u.id)?._count._all ?? 0,
      upheldReports: upheld.find((c) => c.authorId === u.id)?._count._all ?? 0,
      blocked: !!u.confessionsBlockedAt,
      suspended: !!u.suspendedUntil && u.suspendedUntil > now,
    });
  }
  return out;
}

export async function shapeReports(
  rows: Awaited<ReturnType<typeof prisma.confessionReport.findMany>>,
): Promise<ConfessionReportRow[]> {
  const confessionIds = [...new Set(rows.filter((r) => r.targetType === "CONFESSION").map((r) => r.targetId))];
  const commentIds = [...new Set(rows.filter((r) => r.targetType === "COMMENT").map((r) => r.targetId))];
  const reporterIds = [...new Set(rows.map((r) => r.reporterId).filter((x): x is string => !!x))];
  const adminIds = [...new Set(rows.map((r) => r.resolvedById).filter((x): x is string => !!x))];

  const authorIds = [...new Set(rows.map((r) => r.authorId).filter((x): x is string => !!x))];
  const [confessions, comments, reporters, admins, histories] = await Promise.all([
    confessionIds.length ? prisma.confession.findMany({ where: { id: { in: confessionIds } }, select: { id: true, status: true } }) : [],
    commentIds.length
      ? prisma.confessionComment.findMany({ where: { id: { in: commentIds } }, select: { id: true, removedAt: true, confession: { select: { status: true } } } })
      : [],
    reporterIds.length ? prisma.user.findMany({ where: { id: { in: reporterIds } }, select: { id: true, displayName: true } }) : [],
    adminIds.length ? prisma.adminUser.findMany({ where: { id: { in: adminIds } }, select: { id: true, displayName: true } }) : [],
    authorHistories(authorIds),
  ]);

  const state = new Map<string, ReportTargetState>();
  for (const c of confessions) {
    state.set(`CONFESSION:${c.id}`, c.status === "APPROVED" ? "LIVE" : c.status === "PENDING" ? "WAITING" : "TAKEN_DOWN");
  }
  for (const c of comments) {
    state.set(`COMMENT:${c.id}`, c.removedAt || c.confession.status !== "APPROVED" ? "TAKEN_DOWN" : "LIVE");
  }
  const reporterName = new Map(reporters.map((u) => [u.id, u.displayName]));
  const adminName = new Map(admins.map((a) => [a.id, a.displayName]));

  return rows.map((r) => ({
    id: r.id,
    targetType: r.targetType,
    targetId: r.targetId,
    confessionId: r.confessionId,
    reason: r.reason,
    notes: r.notes,
    status: r.status,
    reporterId: r.reporterId,
    reporterName: r.reporterId ? reporterName.get(r.reporterId) ?? null : null,
    snapshot: r.snapshot,
    isAnonymous: r.isAnonymous,
    targetState: state.get(`${r.targetType}:${r.targetId}`) ?? "DELETED",
    createdAt: r.createdAt.toISOString(),
    resolvedAt: r.resolvedAt?.toISOString() ?? null,
    resolvedByName: r.resolvedById ? adminName.get(r.resolvedById) ?? null : null,
    resolution: r.resolution,
    authorHistory: r.authorId ? histories.get(r.authorId) ?? null : null,
  }));
}

export async function listConfessionReports(opts: {
  status: ReportStatus;
  page?: number;
  perPage?: number;
}): Promise<{
  items: ConfessionReportRow[];
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
  counts: Record<ReportStatus, number>;
}> {
  const perPage = Math.min(100, Math.max(5, opts.perPage ?? 25));
  const page = Math.max(1, opts.page ?? 1);
  const [rows, grouped] = await Promise.all([
    prisma.confessionReport.findMany({
      where: { status: opts.status },
      // Oldest open first; newest closed first.
      orderBy: { createdAt: opts.status === ReportStatus.OPEN ? "asc" : "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
    }),
    prisma.confessionReport.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const counts: Record<ReportStatus, number> = { OPEN: 0, RESOLVED: 0, DISMISSED: 0 };
  for (const g of grouped) counts[g.status] = g._count._all;
  const total = counts[opts.status];
  return {
    items: await shapeReports(rows),
    total,
    page,
    perPage,
    totalPages: Math.max(1, Math.ceil(total / perPage)),
    counts,
  };
}

export async function openConfessionReportCount(): Promise<number> {
  return prisma.confessionReport.count({ where: { status: ReportStatus.OPEN } });
}
