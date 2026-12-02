/**
 * Reports on article, library-clip and gratitude comments.
 *
 * Same contract as feed reports (src/lib/posts-user.ts → reportPost):
 *   • one OPEN report per member per comment, enforced by the
 *     (reporterId, openKey) unique index — a second tap answers
 *     { duplicate: true } instead of failing;
 *   • admins hear about it through a POST_REPORTED notification;
 *   • closing a report (resolve or dismiss) clears openKey so the same
 *     member can report the same comment again later.
 *
 * These comments have no Post row, so they can't live in PostReport;
 * ContentCommentReport keeps loose ids (no FKs) so deleting a comment or
 * an account never deletes the report history.
 *
 * Removing a comment from here goes through the same code each kind's own
 * admin moderation uses: setArticleCommentStatus / setClipCommentStatus
 * (soft remove, status REMOVED + reason, counter recount) and, for
 * gratitude comments (which have no status column), the hard delete +
 * recount in removeGratitudeCommentAsAdmin.
 */

import type { ContentCommentKind, Prisma, ReportReason } from "@prisma/client";
import { AdminAction, ReportStatus } from "@prisma/client";
import { prisma } from "./db";
import { createForAllAdmins } from "./admin-notifications";
import { logAdminAction } from "./admin-action-log";
import { setArticleCommentStatus } from "./articles-admin";
import { setClipCommentStatus } from "./clip-comments";
import { removeGratitudeCommentAsAdmin } from "./gratitude-comments";

export const COMMENT_KINDS: readonly ContentCommentKind[] = [
  "ARTICLE_COMMENT",
  "CLIP_COMMENT",
  "GRATITUDE_COMMENT",
] as const;

export function isCommentKind(x: unknown): x is ContentCommentKind {
  return typeof x === "string" && (COMMENT_KINDS as readonly string[]).includes(x);
}

const KIND_LABEL: Record<ContentCommentKind, string> = {
  ARTICLE_COMMENT: "article comment",
  CLIP_COMMENT: "library clip comment",
  GRATITUDE_COMMENT: "gratitude comment",
};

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

/** Where the admin page lives (also the notification actionUrl). */
export const COMMENT_REPORTS_ADMIN_URL = "/admin/comment-reports";

/** The bits of a comment a report needs, whichever table it lives in. */
interface CommentLookup {
  id: string;
  authorId: string;
  authorNameSnapshot: string;
  isAnonymous: boolean;
  body: string;
  /** false = removed by a moderator (article/clip) or its entry isn't approved (gratitude). */
  live: boolean;
}

async function findComment(kind: ContentCommentKind, id: string): Promise<CommentLookup | null> {
  const select = { id: true, authorId: true, authorNameSnapshot: true, isAnonymous: true, body: true } as const;
  if (kind === "ARTICLE_COMMENT") {
    const c = await prisma.articleComment.findUnique({ where: { id }, select: { ...select, status: true } });
    return c ? { ...c, live: c.status === "PUBLISHED" } : null;
  }
  if (kind === "CLIP_COMMENT") {
    const c = await prisma.clipComment.findUnique({ where: { id }, select: { ...select, status: true } });
    return c ? { ...c, live: c.status === "PUBLISHED" } : null;
  }
  const c = await prisma.gratitudeComment.findUnique({ where: { id }, select: { ...select, entry: { select: { status: true } } } });
  return c ? { ...c, live: c.entry.status === "APPROVED" } : null;
}

export class CommentReportError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/**
 * File a report. Throws CommentReportError(404) when the comment doesn't
 * exist or was removed, (400) when it's the reporter's own comment.
 */
export async function reportContentComment(input: {
  kind: ContentCommentKind;
  commentId: string;
  reporterId: string;
  reason: ReportReason;
  notes?: string;
}): Promise<{ ok: true; id: string; duplicate: boolean }> {
  const comment = await findComment(input.kind, input.commentId);
  if (!comment || !comment.live) throw new CommentReportError("Comment not found", 404);
  if (comment.authorId === input.reporterId) {
    throw new CommentReportError("You can't report your own comment", 400);
  }

  const openKey = `${input.kind}:${input.commentId}`;
  const dupe = await prisma.contentCommentReport.findFirst({
    where: { reporterId: input.reporterId, openKey, status: ReportStatus.OPEN },
    select: { id: true },
  });
  if (dupe) return { ok: true, id: dupe.id, duplicate: true };

  let id: string;
  try {
    const row = await prisma.contentCommentReport.create({
      data: {
        kind: input.kind,
        commentId: input.commentId,
        reporterId: input.reporterId,
        reason: input.reason,
        notes: input.notes?.trim().slice(0, 2000) || null,
        openKey,
      },
      select: { id: true },
    });
    id = row.id;
  } catch (err) {
    // P2002: a double tap got past the lookup; the first one won.
    if (typeof err === "object" && err !== null && (err as { code?: string }).code === "P2002") {
      const existing = await prisma.contentCommentReport.findFirst({
        where: { reporterId: input.reporterId, openKey, status: ReportStatus.OPEN },
        select: { id: true },
      });
      if (existing) return { ok: true, id: existing.id, duplicate: true };
    }
    throw err;
  }

  const author = comment.isAnonymous ? "an anonymous member" : comment.authorNameSnapshot;
  const snippet = comment.body.replace(/\s+/g, " ").trim();
  await createForAllAdmins({
    type: "POST_REPORTED",
    title: `${capitalise(KIND_LABEL[input.kind])} reported (${REASON_LABEL[input.reason]})`,
    message: `A ${KIND_LABEL[input.kind]} by ${author} was flagged: "${snippet.slice(0, 80)}${snippet.length > 80 ? "…" : ""}"`,
    actionUrl: COMMENT_REPORTS_ADMIN_URL,
  });

  return { ok: true, id, duplicate: false };
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* ── Admin queue ─────────────────────────────────────────────── */

export interface CommentReportTarget {
  kind: ContentCommentKind;
  /** Article comments. */
  articleId: string | null;
  articleSlug: string | null;
  /** Clip comments. */
  clipId: string | null;
  themeSlug: string | null;
  /** Gratitude comments. */
  entryId: string | null;
  /** Article / clip title, or the first words of the gratitude entry. */
  title: string | null;
}

export interface CommentReportRow {
  id: string;
  kind: ContentCommentKind;
  commentId: string;
  reporterId: string | null;
  reporterName: string | null;
  reason: ReportReason;
  notes: string | null;
  status: ReportStatus;
  resolvedByName: string | null;
  resolvedAt: string | null;
  resolution: string | null;
  createdAt: string;
  /** null when the comment no longer exists (deleted by its author or with its parent). */
  comment: {
    body: string;
    /** Admins see the real author, with the anonymous flag beside it. */
    authorId: string;
    authorName: string;
    isAnonymous: boolean;
    /** "PUBLISHED" | "REMOVED" for article/clip comments; gratitude comments are always "PUBLISHED". */
    status: "PUBLISHED" | "REMOVED";
    createdAt: string;
  } | null;
  target: CommentReportTarget | null;
}

const MAX_PER_PAGE = 100;
const PREVIEW_MAX = 600;

type Snapshot = NonNullable<CommentReportRow["comment"]>;

export async function listCommentReports(opts: {
  status: ReportStatus;
  kind?: ContentCommentKind;
  page: number;
  perPage: number;
}): Promise<{
  items: CommentReportRow[];
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
  counts: Record<ReportStatus, number>;
}> {
  const page = Math.max(1, Number.isFinite(opts.page) ? opts.page : 1);
  const perPage = Math.min(MAX_PER_PAGE, Math.max(5, Number.isFinite(opts.perPage) ? opts.perPage : 25));
  const kindWhere: Prisma.ContentCommentReportWhereInput = opts.kind ? { kind: opts.kind } : {};
  const where: Prisma.ContentCommentReportWhereInput = { ...kindWhere, status: opts.status };

  const [rows, total, grouped] = await Promise.all([
    prisma.contentCommentReport.findMany({
      where,
      orderBy: { createdAt: opts.status === ReportStatus.OPEN ? "asc" : "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
    }),
    prisma.contentCommentReport.count({ where }),
    prisma.contentCommentReport.groupBy({ by: ["status"], where: kindWhere, _count: { _all: true } }),
  ]);

  const counts: Record<ReportStatus, number> = { OPEN: 0, RESOLVED: 0, DISMISSED: 0 };
  for (const g of grouped) counts[g.status] = g._count._all;

  const idsOf = (k: ContentCommentKind) => [...new Set(rows.filter((r) => r.kind === k).map((r) => r.commentId))];
  const articleIds = idsOf("ARTICLE_COMMENT");
  const clipIds = idsOf("CLIP_COMMENT");
  const gratitudeIds = idsOf("GRATITUDE_COMMENT");
  const reporterIds = [...new Set(rows.map((r) => r.reporterId).filter((x): x is string => !!x))];
  const adminIds = [...new Set(rows.map((r) => r.resolvedById).filter((x): x is string => !!x))];

  const base = { id: true, authorId: true, authorNameSnapshot: true, isAnonymous: true, body: true, createdAt: true } as const;
  const [articleComments, clipComments, gratitudeComments, reporters, admins] = await Promise.all([
    articleIds.length
      ? prisma.articleComment.findMany({
          where: { id: { in: articleIds } },
          select: { ...base, status: true, article: { select: { id: true, slug: true, title: true } } },
        })
      : [],
    clipIds.length
      ? prisma.clipComment.findMany({
          where: { id: { in: clipIds } },
          select: { ...base, status: true, clip: { select: { id: true, title: true, theme: { select: { slug: true } } } } },
        })
      : [],
    gratitudeIds.length
      ? prisma.gratitudeComment.findMany({
          where: { id: { in: gratitudeIds } },
          select: { ...base, entry: { select: { id: true, body: true } } },
        })
      : [],
    reporterIds.length
      ? prisma.user.findMany({ where: { id: { in: reporterIds } }, select: { id: true, displayName: true } })
      : [],
    adminIds.length
      ? prisma.adminUser.findMany({ where: { id: { in: adminIds } }, select: { id: true, displayName: true } })
      : [],
  ]);

  const preview = (s: string) => (s.length > PREVIEW_MAX ? `${s.slice(0, PREVIEW_MAX)}…` : s);
  const snap = (c: { authorId: string; authorNameSnapshot: string; isAnonymous: boolean; body: string; createdAt: Date }, status: "PUBLISHED" | "REMOVED"): Snapshot => ({
    body: preview(c.body),
    authorId: c.authorId,
    authorName: c.authorNameSnapshot,
    isAnonymous: c.isAnonymous,
    status,
    createdAt: c.createdAt.toISOString(),
  });
  const empty = { articleId: null, articleSlug: null, clipId: null, themeSlug: null, entryId: null };

  const found = new Map<string, { comment: Snapshot; target: CommentReportTarget }>();
  for (const c of articleComments) {
    found.set(`ARTICLE_COMMENT:${c.id}`, {
      comment: snap(c, c.status),
      target: { ...empty, kind: "ARTICLE_COMMENT", articleId: c.article.id, articleSlug: c.article.slug, title: c.article.title },
    });
  }
  for (const c of clipComments) {
    found.set(`CLIP_COMMENT:${c.id}`, {
      comment: snap(c, c.status),
      target: { ...empty, kind: "CLIP_COMMENT", clipId: c.clip.id, themeSlug: c.clip.theme.slug, title: c.clip.title },
    });
  }
  for (const c of gratitudeComments) {
    const t = c.entry.body.replace(/\s+/g, " ").trim();
    found.set(`GRATITUDE_COMMENT:${c.id}`, {
      comment: snap(c, "PUBLISHED"),
      target: { ...empty, kind: "GRATITUDE_COMMENT", entryId: c.entry.id, title: t.length > 80 ? `${t.slice(0, 80)}…` : t },
    });
  }
  const reporterName = new Map(reporters.map((u) => [u.id, u.displayName]));
  const adminName = new Map(admins.map((a) => [a.id, a.displayName]));

  return {
    items: rows.map((r) => {
      const hit = found.get(`${r.kind}:${r.commentId}`);
      return {
        id: r.id,
        kind: r.kind,
        commentId: r.commentId,
        reporterId: r.reporterId,
        reporterName: r.reporterId ? reporterName.get(r.reporterId) ?? null : null,
        reason: r.reason,
        notes: r.notes,
        status: r.status,
        resolvedByName: r.resolvedById ? adminName.get(r.resolvedById) ?? null : null,
        resolvedAt: r.resolvedAt?.toISOString() ?? null,
        resolution: r.resolution,
        createdAt: r.createdAt.toISOString(),
        comment: hit?.comment ?? null,
        target: hit?.target ?? null,
      };
    }),
    total,
    page,
    perPage,
    totalPages: Math.max(1, Math.ceil(total / perPage)),
    counts,
  };
}

/**
 * Resolve or dismiss a report. With removeComment (resolve only) the
 * comment is taken down through its kind's own moderation path, and every
 * other open report on the same comment is resolved with it — there is
 * nothing left for them to point at.
 */
export async function closeCommentReport(input: {
  adminId: string;
  id: string;
  action: "resolve" | "dismiss";
  resolution?: string | null;
  removeComment?: boolean;
}): Promise<{ ok: true; status: ReportStatus; commentRemoved: boolean; closed: number }> {
  const report = await prisma.contentCommentReport.findUnique({ where: { id: input.id } });
  if (!report) throw new CommentReportError("Report not found", 404);
  if (report.status !== ReportStatus.OPEN) throw new CommentReportError("This report is already closed", 409);
  if (input.removeComment && input.action !== "resolve") {
    throw new CommentReportError("removeComment only goes with resolve", 400);
  }

  const resolution = input.resolution?.trim().slice(0, 2000) || null;
  let commentRemoved = false;
  if (input.removeComment) {
    commentRemoved = await removeReportedComment(report.kind, report.commentId, resolution);
  }

  const status = input.action === "dismiss" ? ReportStatus.DISMISSED : ReportStatus.RESOLVED;
  const data = { status, resolvedById: input.adminId, resolvedAt: new Date(), resolution, openKey: null };
  const closed = commentRemoved
    ? (
        await prisma.contentCommentReport.updateMany({
          where: { kind: report.kind, commentId: report.commentId, status: ReportStatus.OPEN },
          data,
        })
      ).count
    : (
        await prisma.contentCommentReport.updateMany({
          where: { id: report.id, status: ReportStatus.OPEN },
          data,
        })
      ).count;

  await logAdminAction({
    adminId: input.adminId,
    action: input.action === "dismiss" ? AdminAction.REPORT_DISMISSED : AdminAction.REPORT_RESOLVED,
    targetUserId: null,
    reason: resolution,
    meta: {
      commentReportId: report.id,
      kind: report.kind,
      commentId: report.commentId,
      commentRemoved,
      closed,
    },
  });

  return { ok: true, status, commentRemoved, closed };
}

/** Returns false when the comment is already gone (nothing to remove). */
async function removeReportedComment(kind: ContentCommentKind, commentId: string, reason: string | null): Promise<boolean> {
  if (kind === "ARTICLE_COMMENT") {
    const c = await prisma.articleComment.findUnique({ where: { id: commentId }, select: { id: true } });
    if (!c) return false;
    await setArticleCommentStatus(commentId, "REMOVED", reason);
    return true;
  }
  if (kind === "CLIP_COMMENT") {
    const c = await prisma.clipComment.findUnique({ where: { id: commentId }, select: { id: true } });
    if (!c) return false;
    await setClipCommentStatus(commentId, "REMOVED", reason);
    return true;
  }
  return removeGratitudeCommentAsAdmin(commentId);
}

export async function openCommentReportCount(): Promise<number> {
  return prisma.contentCommentReport.count({ where: { status: ReportStatus.OPEN } });
}
