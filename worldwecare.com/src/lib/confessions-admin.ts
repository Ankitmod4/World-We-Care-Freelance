/**
 * The Confession Wall — the moderators' side. Everything here needs the
 * `confessions.moderate` permission (API_RULES / PAGE_RULES).
 *
 * WHAT A MODERATOR SEES. The text, the photo or video, the category,
 * reports, comments and the history of what other moderators did. NOT
 * who wrote an anonymous confession or comment: that comes only from
 * `revealConfessionAuthor`, which
 *   • works only once the thing has been reported (Robert's question
 *     2.1, our suggestion: identity is looked at for serious misuse,
 *     not out of curiosity);
 *   • needs a written reason;
 *   • is written to the audit log and shows in the confession's history
 *     for every other moderator to see.
 * Blocking an author from the wall works from the confession itself,
 * so it does not need the reveal.
 *
 * Every action is logged with meta.confessionId, which is how a
 * confession's history is read back.
 */

import type { ConfessionReportTarget, ConfessionStatus, Prisma } from "@prisma/client";
import { AdminAction, ReportStatus } from "@prisma/client";
import { prisma } from "./db";
import { logAdminAction } from "./admin-action-log";
import { createUserNotification } from "./notifications";
import { getSetting, setSettings } from "./settings";
import { readVideo, type AttachedVideo } from "./attached-media";
import { REQUIRE_APPROVAL_KEY, CONFESSION_SEARCH_MAX, type HeldReason } from "./confessions";
import { recountConfessionComments } from "./confession-comments";
import { closeOpenReportsOn, shapeReports, type ConfessionReportRow } from "./confession-reports";
import { tellReporters } from "./report-outcome";
import { suspendUserAdmin } from "./users-admin";

export class ConfessionAdminError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const REASON_MIN = 5;

export type ConfessionAdminStatus = ConfessionStatus | "REPORTED" | "ALL";
export const CONFESSION_ADMIN_STATUSES: readonly ConfessionAdminStatus[] = [
  "PENDING", "REPORTED", "APPROVED", "REJECTED", "REMOVED", "ALL",
];
export function isConfessionAdminStatus(x: unknown): x is ConfessionAdminStatus {
  return typeof x === "string" && (CONFESSION_ADMIN_STATUSES as readonly string[]).includes(x);
}

export type ConfessionDecision = "approve" | "reject" | "remove" | "restore";
export const CONFESSION_DECISIONS: readonly ConfessionDecision[] = ["approve", "reject", "remove", "restore"];

export interface ConfessionAdminItem {
  id: string;
  body: string;
  isAnonymous: boolean;
  /** null when anonymous — see revealConfessionAuthor. */
  author: { id: string; name: string; avatar: string | null } | null;
  imageUrl: string | null;
  video: AttachedVideo | null;
  status: ConfessionStatus;
  heldReason: HeldReason | null;
  rejectionReason: string | null;
  supportCount: number;
  commentCount: number;
  /** Open reports on it or on its comments. */
  openReports: number;
  category: { id: string; name: string; slug: string; emoji: string | null } | null;
  createdAt: string;
  editedAt: string | null;
  reviewedAt: string | null;
}

const include = { category: { select: { id: true, name: true, slug: true, emoji: true } } } as const;
type Row = Prisma.ConfessionGetPayload<{ include: typeof include }>;

async function shape(rows: Row[]): Promise<ConfessionAdminItem[]> {
  const ids = rows.map((r) => r.id);
  const named = [...new Set(rows.filter((r) => !r.isAnonymous).map((r) => r.authorId))];
  const [users, open] = await Promise.all([
    named.length ? prisma.user.findMany({ where: { id: { in: named } }, select: { id: true, displayName: true, avatarUrl: true } }) : [],
    ids.length
      ? prisma.confessionReport.groupBy({ by: ["confessionId"], where: { confessionId: { in: ids }, status: ReportStatus.OPEN }, _count: { _all: true } })
      : [],
  ]);
  const byId = new Map(users.map((u) => [u.id, u]));
  const openBy = new Map(open.map((g) => [g.confessionId, g._count._all]));
  return rows.map((r) => {
    const u = r.isAnonymous ? undefined : byId.get(r.authorId);
    return {
      id: r.id,
      body: r.body,
      isAnonymous: r.isAnonymous,
      author: r.isAnonymous
        ? null
        : { id: r.authorId, name: u?.displayName ?? r.authorNameSnapshot, avatar: u?.avatarUrl ?? r.authorAvatarSnapshot },
      imageUrl: r.imageUrl,
      video: readVideo(r.video),
      status: r.status,
      heldReason: r.status === "PENDING" ? ((r.heldReason as HeldReason | null) ?? "REVIEW") : null,
      rejectionReason: r.rejectionReason,
      supportCount: r.supportCount,
      commentCount: r.commentCount,
      openReports: openBy.get(r.id) ?? 0,
      category: r.category,
      createdAt: r.createdAt.toISOString(),
      editedAt: r.editedAt?.toISOString() ?? null,
      reviewedAt: r.reviewedAt?.toISOString() ?? null,
    };
  });
}

/* ── the queue ─────────────────────────────────────────────────── */

export async function listConfessionsAdmin(opts: {
  status?: ConfessionAdminStatus;
  q?: string | null;
  categoryId?: string | null;
  page?: number;
  perPage?: number;
}): Promise<{
  items: ConfessionAdminItem[];
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
  counts: Record<ConfessionAdminStatus, number>;
}> {
  const status = opts.status ?? "PENDING";
  const perPage = Math.min(100, Math.max(5, opts.perPage ?? 25));
  const page = Math.max(1, opts.page ?? 1);

  const reportedIds = (
    await prisma.confessionReport.findMany({
      where: { status: ReportStatus.OPEN },
      distinct: ["confessionId"],
      select: { confessionId: true },
    })
  ).map((r) => r.confessionId);

  const base: Prisma.ConfessionWhereInput[] = [];
  const q = opts.q?.trim().slice(0, CONFESSION_SEARCH_MAX);
  if (q) base.push({ body: { contains: q } });
  if (opts.categoryId) base.push({ categoryId: opts.categoryId });

  const where: Prisma.ConfessionWhereInput = {
    AND: [
      ...base,
      status === "ALL" ? {} : status === "REPORTED" ? { id: { in: reportedIds } } : { status },
    ],
  };

  const [rows, total, grouped, reported] = await Promise.all([
    prisma.confession.findMany({
      where,
      // The waiting queue reads oldest first, like every other queue.
      orderBy: status === "PENDING" ? [{ createdAt: "asc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * perPage,
      take: perPage,
      include,
    }),
    prisma.confession.count({ where }),
    prisma.confession.groupBy({ by: ["status"], where: { AND: base }, _count: { _all: true } }),
    prisma.confession.count({ where: { AND: [...base, { id: { in: reportedIds } }] } }),
  ]);

  const counts: Record<ConfessionAdminStatus, number> = { PENDING: 0, APPROVED: 0, REJECTED: 0, REMOVED: 0, REPORTED: reported, ALL: 0 };
  for (const g of grouped) {
    counts[g.status] = g._count._all;
    counts.ALL += g._count._all;
  }
  return { items: await shape(rows), total, page, perPage, totalPages: Math.max(1, Math.ceil(total / perPage)), counts };
}

export async function pendingConfessionCount(): Promise<number> {
  return prisma.confession.count({ where: { status: "PENDING" } });
}

/* ── one confession ────────────────────────────────────────────── */

export interface ConfessionAdminComment {
  id: string;
  parentId: string | null;
  body: string;
  isAnonymous: boolean;
  /** null when anonymous. */
  author: { id: string; name: string } | null;
  likeCount: number;
  createdAt: string;
  removedAt: string | null;
  removedReason: string | null;
  openReports: number;
  /** Reported at some point, so its author may be revealed. */
  canReveal: boolean;
}

export interface ConfessionHistoryRow {
  id: string;
  action: AdminAction;
  adminName: string | null;
  reason: string | null;
  /** Comment actions say which comment. */
  commentId: string | null;
  createdAt: string;
}

export interface ConfessionAdminDetail {
  item: ConfessionAdminItem;
  comments: ConfessionAdminComment[];
  reports: ConfessionReportRow[];
  history: ConfessionHistoryRow[];
  /** The author is barred from posting on the wall. */
  authorBlocked: boolean;
  /** Anonymous and reported: the reveal action is open. */
  canReveal: boolean;
  allowedActions: ConfessionDecision[];
}

export function allowedConfessionActions(status: ConfessionStatus): ConfessionDecision[] {
  switch (status) {
    case "PENDING": return ["approve", "reject"];
    case "APPROVED": return ["remove"];
    case "REJECTED": return ["approve"];
    case "REMOVED": return ["restore"];
  }
}

export async function getConfessionAdmin(id: string): Promise<ConfessionAdminDetail | null> {
  const row = await prisma.confession.findUnique({ where: { id }, include });
  if (!row) return null;

  const [item] = await shape([row]);
  const [commentRows, reportRows, logs, author] = await Promise.all([
    prisma.confessionComment.findMany({ where: { confessionId: id }, orderBy: { createdAt: "asc" }, take: 1000 }),
    prisma.confessionReport.findMany({ where: { confessionId: id }, orderBy: { createdAt: "desc" }, take: 200 }),
    prisma.adminActionLog.findMany({
      where: { meta: { path: "$.confessionId", equals: id } },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { id: true, action: true, reason: true, meta: true, createdAt: true, admin: { select: { displayName: true } } },
    }),
    prisma.user.findUnique({ where: { id: row.authorId }, select: { confessionsBlockedAt: true } }),
  ]);

  const named = [...new Set(commentRows.filter((c) => !c.isAnonymous).map((c) => c.authorId))];
  const users = named.length ? await prisma.user.findMany({ where: { id: { in: named } }, select: { id: true, displayName: true } }) : [];
  const nameOf = new Map(users.map((u) => [u.id, u.displayName]));
  const reportedComments = new Set(reportRows.filter((r) => r.targetType === "COMMENT").map((r) => r.targetId));
  const openOn = new Map<string, number>();
  for (const r of reportRows) {
    if (r.status === ReportStatus.OPEN) openOn.set(r.targetId, (openOn.get(r.targetId) ?? 0) + 1);
  }

  return {
    item: item!,
    comments: commentRows.map((c) => ({
      id: c.id,
      parentId: c.parentId,
      body: c.body,
      isAnonymous: c.isAnonymous,
      author: c.isAnonymous ? null : { id: c.authorId, name: nameOf.get(c.authorId) ?? c.authorNameSnapshot },
      likeCount: c.likeCount,
      createdAt: c.createdAt.toISOString(),
      removedAt: c.removedAt?.toISOString() ?? null,
      removedReason: c.removedReason,
      openReports: openOn.get(c.id) ?? 0,
      canReveal: c.isAnonymous && reportedComments.has(c.id),
    })),
    reports: await shapeReports(reportRows),
    history: logs.map((l) => {
      const meta = (l.meta ?? {}) as { commentId?: unknown };
      return {
        id: l.id,
        action: l.action,
        adminName: l.admin?.displayName ?? null,
        reason: l.reason,
        commentId: typeof meta.commentId === "string" ? meta.commentId : null,
        createdAt: l.createdAt.toISOString(),
      };
    }),
    authorBlocked: !!author?.confessionsBlockedAt,
    canReveal: row.isAnonymous && reportRows.some((r) => r.targetType === "CONFESSION"),
    allowedActions: allowedConfessionActions(row.status),
  };
}

/* ── decisions ─────────────────────────────────────────────────── */

const AUTHOR_MESSAGE: Record<ConfessionDecision, { title: string; body: (reason: string | null) => string }> = {
  approve: { title: "Your confession is on the wall", body: () => "A moderator has checked it and it's now visible to everyone." },
  reject: {
    title: "Your confession wasn't published",
    body: (r) => (r ? `Reason: ${r}` : "It didn't meet the community guidelines."),
  },
  remove: { title: "Your confession was taken down", body: (r) => (r ? `Reason: ${r}` : "It broke the community guidelines.") },
  restore: { title: "Your confession is back on the wall", body: () => "A moderator has restored it." },
};

export async function decideConfession(
  adminId: string,
  id: string,
  decision: ConfessionDecision,
  rawReason?: unknown,
): Promise<ConfessionAdminDetail> {
  const row = await prisma.confession.findUnique({ where: { id }, select: { status: true, authorId: true } });
  if (!row) throw new ConfessionAdminError("Confession not found", 404);
  if (!allowedConfessionActions(row.status).includes(decision)) {
    throw new ConfessionAdminError("That can't be done to this confession now. Reload to see its current state.", 409);
  }
  const reason = typeof rawReason === "string" ? rawReason.trim().slice(0, 2000) || null : null;
  if (decision === "remove" && (!reason || reason.length < REASON_MIN)) {
    throw new ConfessionAdminError("Say why it's being taken down. The author is told.", 400);
  }

  const status: ConfessionStatus =
    decision === "approve" || decision === "restore" ? "APPROVED" : decision === "reject" ? "REJECTED" : "REMOVED";
  await prisma.confession.update({
    where: { id },
    data: {
      status,
      heldReason: null,
      rejectionReason: status === "APPROVED" ? null : reason,
      reviewedAt: new Date(),
      reviewedBy: adminId,
    },
  });

  if (decision === "remove") await closeOpenReportsOn(adminId, "CONFESSION", id, reason);

  await logAdminAction({
    adminId,
    action:
      decision === "approve" ? AdminAction.CONTENT_APPROVED
      : decision === "reject" ? AdminAction.CONTENT_REJECTED
      : decision === "remove" ? AdminAction.CONFESSION_REMOVED
      : AdminAction.CONFESSION_RESTORED,
    // Deliberately no targetUserId: the log would otherwise name the
    // author of an anonymous confession to anyone who reads it.
    reason,
    meta: { kind: "confession", confessionId: id },
  });

  const msg = AUTHOR_MESSAGE[decision];
  await createUserNotification({
    userId: row.authorId,
    type: "CONFESSION_UPDATE",
    title: msg.title,
    body: msg.body(reason),
    actionUrl: `/confessions/${id}`,
  });

  return (await getConfessionAdmin(id))!;
}

export async function moderateConfessionComment(
  adminId: string,
  commentId: string,
  action: "remove" | "restore",
  rawReason?: unknown,
): Promise<ConfessionAdminDetail> {
  const c = await prisma.confessionComment.findUnique({ where: { id: commentId }, select: { confessionId: true, removedAt: true } });
  if (!c) throw new ConfessionAdminError("Comment not found", 404);
  const reason = typeof rawReason === "string" ? rawReason.trim().slice(0, 2000) || null : null;

  if (action === "remove") {
    if (c.removedAt) throw new ConfessionAdminError("That comment is already removed.", 409);
    if (!reason || reason.length < REASON_MIN) throw new ConfessionAdminError("Say why it's being removed.", 400);
    await prisma.confessionComment.update({ where: { id: commentId }, data: { removedAt: new Date(), removedReason: reason, removedBy: adminId } });
    await closeOpenReportsOn(adminId, "COMMENT", commentId, reason);
  } else {
    if (!c.removedAt) throw new ConfessionAdminError("That comment isn't removed.", 409);
    await prisma.confessionComment.update({ where: { id: commentId }, data: { removedAt: null, removedReason: null, removedBy: null } });
  }
  await recountConfessionComments(c.confessionId);
  await logAdminAction({
    adminId,
    action: action === "remove" ? AdminAction.CONFESSION_COMMENT_REMOVED : AdminAction.CONFESSION_COMMENT_RESTORED,
    reason,
    meta: { kind: "confession", confessionId: c.confessionId, commentId },
  });
  return (await getConfessionAdmin(c.confessionId))!;
}

/* ── reports ───────────────────────────────────────────────────── */

/**
 * Resolve or dismiss one report. With `takeDown` (resolve only) the
 * reported confession or comment is taken down too, which closes every
 * other open report on it.
 */
export async function closeConfessionReport(input: {
  adminId: string;
  id: string;
  action: "resolve" | "dismiss";
  resolution?: unknown;
  takeDown?: boolean;
}): Promise<{ status: ReportStatus; takenDown: boolean; confessionId: string }> {
  const report = await prisma.confessionReport.findUnique({ where: { id: input.id } });
  if (!report) throw new ConfessionAdminError("Report not found", 404);
  if (report.status !== ReportStatus.OPEN) throw new ConfessionAdminError("This report is already closed.", 409);
  if (input.takeDown && input.action !== "resolve") throw new ConfessionAdminError("Taking it down goes with resolve.", 400);
  const resolution = typeof input.resolution === "string" ? input.resolution.trim().slice(0, 2000) || null : null;

  let takenDown = false;
  if (input.takeDown) {
    if (report.targetType === "CONFESSION") {
      const c = await prisma.confession.findUnique({ where: { id: report.targetId }, select: { status: true } });
      if (c?.status === "APPROVED") {
        await decideConfession(input.adminId, report.targetId, "remove", resolution ?? "Taken down after a report.");
        takenDown = true;
      }
    } else {
      const c = await prisma.confessionComment.findUnique({ where: { id: report.targetId }, select: { removedAt: true } });
      if (c && !c.removedAt) {
        await moderateConfessionComment(input.adminId, report.targetId, "remove", resolution ?? "Removed after a report.");
        takenDown = true;
      }
    }
  }

  const status = input.action === "dismiss" ? ReportStatus.DISMISSED : ReportStatus.RESOLVED;
  // Taking it down already closed this one along with the rest.
  if (!takenDown) {
    await prisma.confessionReport.update({
      where: { id: report.id },
      data: { status, resolvedById: input.adminId, resolvedAt: new Date(), resolution, openKey: null },
    });
    await tellReporters([report.reporterId], "kept");
  }
  await logAdminAction({
    adminId: input.adminId,
    action: status === ReportStatus.DISMISSED ? AdminAction.REPORT_DISMISSED : AdminAction.REPORT_RESOLVED,
    reason: resolution,
    meta: { kind: "confession", confessionId: report.confessionId, confessionReportId: report.id, takenDown },
  });
  return { status, takenDown, confessionId: report.confessionId };
}

/* ── identity ──────────────────────────────────────────────────── */

export interface RevealedAuthor {
  id: string;
  displayName: string;
  email: string;
  isActive: boolean;
  banned: boolean;
  joinedAt: string;
}

/**
 * The author of a confession or comment, from the post itself or, once
 * its author has deleted it, from a report about it (reports keep the
 * author and outlive the post). Without the fallback, deleting a reported
 * post was a way to escape both the look-up and the block.
 */
async function authorOf(target: { type: ConfessionReportTarget; id: string }) {
  const live =
    target.type === "CONFESSION"
      ? await prisma.confession.findUnique({ where: { id: target.id }, select: { id: true, authorId: true, isAnonymous: true } })
      : await prisma.confessionComment.findUnique({ where: { id: target.id }, select: { confessionId: true, authorId: true, isAnonymous: true } });
  if (live) {
    return { authorId: live.authorId, isAnonymous: live.isAnonymous, confessionId: "confessionId" in live ? live.confessionId : live.id };
  }
  const report = await prisma.confessionReport.findFirst({
    where: { targetType: target.type, targetId: target.id, authorId: { not: null } },
    orderBy: { createdAt: "desc" },
    select: { authorId: true, isAnonymous: true, confessionId: true },
  });
  return report?.authorId ? { authorId: report.authorId, isAnonymous: report.isAnonymous, confessionId: report.confessionId } : null;
}

/**
 * Who wrote this anonymous confession or comment. Reported ones only,
 * with a reason, logged every time.
 */
export async function revealConfessionAuthor(
  adminId: string,
  target: { type: ConfessionReportTarget; id: string },
  rawReason: unknown,
): Promise<RevealedAuthor> {
  const reason = typeof rawReason === "string" ? rawReason.trim().slice(0, 2000) : "";
  if (reason.length < 10) throw new ConfessionAdminError("Write down why you need to know who wrote it (at least 10 characters).", 400);

  const found = await authorOf(target);
  if (!found) throw new ConfessionAdminError("Not found", 404);
  const { confessionId } = found;
  if (!found.isAnonymous) throw new ConfessionAdminError("This one isn't anonymous: the author is already shown.", 400);

  const reported = await prisma.confessionReport.count({ where: { targetType: target.type, targetId: target.id } });
  if (!reported) throw new ConfessionAdminError("An author can only be looked up once their post has been reported.", 403);

  const u = await prisma.user.findUnique({
    where: { id: found.authorId },
    select: { id: true, displayName: true, email: true, isActive: true, bannedAt: true, createdAt: true },
  });
  if (!u) throw new ConfessionAdminError("That account no longer exists.", 404);

  await logAdminAction({
    adminId,
    action: AdminAction.CONFESSION_AUTHOR_REVEALED,
    targetUserId: u.id,
    reason,
    meta: { kind: "confession", confessionId, ...(target.type === "COMMENT" ? { commentId: target.id } : {}) },
  });
  return {
    id: u.id,
    displayName: u.displayName,
    email: u.email,
    isActive: u.isActive,
    banned: !!u.bannedAt,
    joinedAt: u.createdAt.toISOString(),
  };
}

/**
 * Bar (or let back) the author of a confession or comment from posting
 * on the wall, without the moderator learning who they are.
 */
export async function setConfessionAuthorBlocked(
  adminId: string,
  target: { type: ConfessionReportTarget; id: string },
  blocked: boolean,
  rawReason: unknown,
): Promise<{ blocked: boolean }> {
  const reason = typeof rawReason === "string" ? rawReason.trim().slice(0, 2000) : "";
  if (blocked && reason.length < REASON_MIN) throw new ConfessionAdminError("Say why they're being blocked.", 400);
  const found = await authorOf(target);
  if (!found) throw new ConfessionAdminError("Not found", 404);
  const { confessionId } = found;

  const res = await prisma.user.updateMany({
    where: { id: found.authorId },
    data: blocked
      ? { confessionsBlockedAt: new Date(), confessionsBlockedReason: reason }
      : { confessionsBlockedAt: null, confessionsBlockedReason: null },
  });
  if (!res.count) throw new ConfessionAdminError("That account no longer exists.", 404);

  await logAdminAction({
    adminId,
    action: blocked ? AdminAction.CONFESSION_POSTING_BLOCKED : AdminAction.CONFESSION_POSTING_UNBLOCKED,
    // Not for something posted anonymously: the log (and the member's own
    // admin history) would then say who wrote it, which the moderator was
    // promised they wouldn't see. The confession id is kept in meta.
    targetUserId: found.isAnonymous ? null : found.authorId,
    reason: reason || null,
    meta: { kind: "confession", confessionId, ...(target.type === "COMMENT" ? { commentId: target.id } : {}) },
  });
  if (blocked) {
    await createUserNotification({
      userId: found.authorId,
      type: "CONFESSION_UPDATE",
      title: "You can't post on the Confession Wall for now",
      body: reason ? `Reason: ${reason}` : null,
      actionUrl: "/confessions",
    });
  }
  return { blocked };
}

/**
 * Suspend the author of a reported confession or comment from the whole
 * site, without the moderator learning who they are. Needs "Suspend
 * members" as well as confession moderation (checked by the route).
 */
export async function suspendConfessionAuthor(
  adminId: string,
  target: { type: ConfessionReportTarget; id: string },
  days: number,
  rawReason: unknown,
): Promise<{ suspended: true; until: string }> {
  const reason = typeof rawReason === "string" ? rawReason.trim().slice(0, 2000) : "";
  if (reason.length < REASON_MIN) throw new ConfessionAdminError("Say why they're being suspended.", 400);
  if (!Number.isInteger(days) || days < 1 || days > 365) throw new ConfessionAdminError("Suspend for 1 to 365 days.", 400);
  const found = await authorOf(target);
  if (!found) throw new ConfessionAdminError("Not found", 404);
  const reported = await prisma.confessionReport.count({ where: { targetType: target.type, targetId: target.id } });
  if (!reported) throw new ConfessionAdminError("Only the author of something reported can be suspended from here.", 403);
  const exists = await prisma.user.count({ where: { id: found.authorId } });
  if (!exists) throw new ConfessionAdminError("That account no longer exists.", 404);
  const u = await suspendUserAdmin(adminId, found.authorId, days, `${reason} (Confession Wall)`);
  return { suspended: true, until: u.suspendedUntil ?? new Date(Date.now() + days * 86_400_000).toISOString() };
}

/* ── settings ──────────────────────────────────────────────────── */

export interface ConfessionSettings {
  /** Hold every new confession for a moderator (otherwise only ones with banned words). */
  requireApproval: boolean;
}

export async function getConfessionSettings(): Promise<ConfessionSettings> {
  return { requireApproval: (await getSetting<boolean>(REQUIRE_APPROVAL_KEY, false)) === true };
}

export async function saveConfessionSettings(adminId: string, input: { requireApproval?: unknown }): Promise<ConfessionSettings> {
  if (typeof input.requireApproval !== "boolean") throw new ConfessionAdminError("requireApproval must be true or false", 400);
  await setSettings([{ key: REQUIRE_APPROVAL_KEY, value: input.requireApproval }]);
  await logAdminAction({
    adminId,
    action: AdminAction.SETTINGS_UPDATED,
    meta: { area: "confessions", requireApproval: input.requireApproval },
  });
  return getConfessionSettings();
}
