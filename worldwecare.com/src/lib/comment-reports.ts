/**
 * Reports on article, library-clip and gratitude comments, and the one
 * admin queue for every report that isn't about a feed post or a place:
 * lib/content-reports files the rest here, and reported chat messages are
 * read in from their own table.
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
import { tellReporters } from "./report-outcome";
import { createForAdminsAllowed } from "./admin-notifications";
import { logAdminAction } from "./admin-action-log";
import { setArticleCommentStatus } from "./articles-admin";
import { setClipCommentStatus } from "./clip-comments";
import { removeGratitudeCommentAsAdmin } from "./gratitude-comments";
import { moderateMessage } from "./chat-admin";
import { parseAttachments } from "./chat-user";
import { removeMessage } from "./dm";
import { AUTHOR_DELETED } from "./evidence";
import { moderateGratitude } from "./gratitude";
import { deleteMediaByUrls } from "./media";
import { endStream } from "./live-streams";
import { allows, type AccessRule, type AdminAccess } from "./admin-permissions";

export const COMMENT_KINDS: readonly ContentCommentKind[] = [
  "ARTICLE_COMMENT",
  "CLIP_COMMENT",
  "GRATITUDE_COMMENT",
] as const;

/** What the queue can hold. Chat messages live in ChatMessageReport. */
export type ReportKind = ContentCommentKind | "CHAT_MESSAGE";

export function isReportKind(x: unknown): x is ReportKind {
  return typeof x === "string" && x in KIND_LABEL;
}

const KIND_LABEL: Record<ReportKind, string> = {
  ARTICLE_COMMENT: "article comment",
  CLIP_COMMENT: "library clip comment",
  GRATITUDE_COMMENT: "gratitude comment",
  MEMBER: "member",
  DIRECT_MESSAGE: "direct message",
  GRATITUDE_POST: "gratitude post",
  EVENT: "event",
  PETITION: "petition",
  CAMPAIGN: "campaign",
  TOWN_HERO: "town hero",
  LIVE_STREAM: "live stream",
  LIVE_COMMENT: "live chat comment",
  CLASS_MESSAGE: "class chat message",
  GROUP: "group",
  CHAT_MESSAGE: "chat message",
};

/** What "remove" can take down from here. The rest open in their own admin page. */
const REMOVABLE: readonly ReportKind[] = [
  "ARTICLE_COMMENT", "CLIP_COMMENT", "GRATITUDE_COMMENT", "CHAT_MESSAGE", "MEMBER", "DIRECT_MESSAGE", "GRATITUDE_POST",
  // "Remove" takes a stream off air (the record and its chat stay) and hides a live chat comment.
  "LIVE_STREAM", "LIVE_COMMENT",
  // "Remove" hides a class chat message (ClassMessage.hiddenAt), as the teacher's Hide does.
  "CLASS_MESSAGE",
];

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

/**
 * Reported broadcasts and their chat. Besides the community team, the
 * Live Streaming Moderator and the Rescue and First Responders admins
 * work these (PDF 7.4, 7.5, 7.8), and only these.
 */
export const LIVE_REPORT_KINDS: readonly ReportKind[] = ["LIVE_STREAM", "LIVE_COMMENT"];
export const LIVE_REPORT_RULE = ["live.moderate", "rescue.manage", "responders.manage"] as const;
export const REPORT_QUEUE_RULE = ["community.posts", ...LIVE_REPORT_RULE] as const;

/** Reported class chat messages: the education team works these, besides the community team. */
export const CLASS_REPORT_KINDS: readonly ReportKind[] = ["CLASS_MESSAGE"];
export const CLASS_REPORT_RULE = ["community.posts", "education.manage"] as const;
/** Reported groups: the group team (Admin → Groups), besides the community team. */
export const GROUP_REPORT_KINDS: readonly ReportKind[] = ["GROUP"];
export const GROUP_REPORT_RULE = ["community.posts", "community.groups"] as const;

/** Who hears about a new report of this kind (the admins' bell). */
function notifyRuleFor(kind: ReportKind): AccessRule {
  if (LIVE_REPORT_KINDS.includes(kind)) return REPORT_QUEUE_RULE;
  if (CLASS_REPORT_KINDS.includes(kind)) return CLASS_REPORT_RULE;
  if (GROUP_REPORT_KINDS.includes(kind)) return GROUP_REPORT_RULE;
  return "community.posts";
}

/**
 * Which kinds this admin may see and close in the queue: undefined means
 * every kind (the community team). Without community.posts an admin gets
 * the kinds their team works: broadcasts for the live, Rescue and First
 * Responders teams, class chat for education, groups for the group team.
 */
export function reportKindsFor(access: AdminAccess): readonly ReportKind[] | undefined {
  if (allows(access, "community.posts")) return undefined;
  const kinds: ReportKind[] = [];
  if (allows(access, LIVE_REPORT_RULE)) kinds.push(...LIVE_REPORT_KINDS);
  if (allows(access, "education.manage")) kinds.push(...CLASS_REPORT_KINDS);
  if (allows(access, "community.groups")) kinds.push(...GROUP_REPORT_KINDS);
  return kinds;
}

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

  const author = comment.isAnonymous ? "an anonymous member" : comment.authorNameSnapshot;
  const snippet = comment.body.replace(/\s+/g, " ").trim();
  return fileReport({
    ...input,
    message: `A ${KIND_LABEL[input.kind]} by ${author} was flagged: "${snippet.slice(0, 80)}${snippet.length > 80 ? "…" : ""}"`,
  });
}

/** Store it (once per member while it's open) and tell the admins. */
export async function fileReport(input: {
  kind: ContentCommentKind;
  commentId: string;
  reporterId: string;
  reason: ReportReason;
  notes?: string;
  snapshot?: string;
  reportedUserId?: string | null;
  reportedName?: string;
  url?: string | null;
  /** The line in the admins' bell. */
  message: string;
}): Promise<{ ok: true; id: string; duplicate: boolean }> {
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
        snapshot: input.snapshot,
        reportedUserId: input.reportedUserId,
        reportedName: input.reportedName,
        url: input.url,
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

  await createForAdminsAllowed(notifyRuleFor(input.kind), {
    type: "POST_REPORTED",
    title: `${capitalise(KIND_LABEL[input.kind])} reported (${REASON_LABEL[input.reason]})`,
    message: input.message,
    actionUrl: COMMENT_REPORTS_ADMIN_URL,
  });

  return { ok: true, id, duplicate: false };
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* ── Admin queue ─────────────────────────────────────────────── */

export interface CommentReportTarget {
  kind: ReportKind;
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
  kind: ReportKind;
  /** The id of whatever was reported. */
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
    authorId: string | null;
    authorName: string;
    isAnonymous: boolean;
    /** "PUBLISHED" | "REMOVED" for article/clip comments; gratitude comments are always "PUBLISHED". */
    status: "PUBLISHED" | "REMOVED";
    createdAt: string;
    /** Chat messages: the photos sent with it (a photo-only message has no text). */
    photos?: string[];
  } | null;
  target: CommentReportTarget | null;
  /** The page it's on, for members. */
  url: string | null;
  /** The admin page that manages it. */
  adminUrl: string | null;
  /** "Remove" works from this list. Clears the profile, for a member. */
  canRemove: boolean;
}

const MAX_PER_PAGE = 100;
const PREVIEW_MAX = 600;

type Snapshot = NonNullable<CommentReportRow["comment"]>;

export async function listCommentReports(opts: {
  status: ReportStatus;
  kind?: ReportKind;
  /** Only these kinds (an admin who may see only broadcast reports). */
  onlyKinds?: readonly ReportKind[];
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
  const { kind, status } = opts;
  const orderBy = { createdAt: status === ReportStatus.OPEN ? ("asc" as const) : ("desc" as const) };
  // Two tables, one list: the newest page×perPage of each, merged.
  const take = page * perPage;
  const only = opts.onlyKinds?.filter((k): k is ContentCommentKind => k !== "CHAT_MESSAGE");
  const kindWhere: Prisma.ContentCommentReportWhereInput =
    kind && kind !== "CHAT_MESSAGE" ? { kind } : only ? { kind: { in: only } } : {};
  const withContent = kind !== "CHAT_MESSAGE";
  const withChat = (!kind || kind === "CHAT_MESSAGE") && (!opts.onlyKinds || opts.onlyKinds.includes("CHAT_MESSAGE"));

  const [content, chat, contentCounts, chatCounts] = await Promise.all([
    withContent ? prisma.contentCommentReport.findMany({ where: { ...kindWhere, status }, orderBy, take }) : [],
    withChat
      ? prisma.chatMessageReport.findMany({
          where: { status },
          orderBy,
          take,
          include: { message: { include: { room: { select: { id: true, slug: true, name: true } } } } },
        })
      : [],
    withContent ? prisma.contentCommentReport.groupBy({ by: ["status"], where: kindWhere, _count: { _all: true } }) : [],
    withChat ? prisma.chatMessageReport.groupBy({ by: ["status"], _count: { _all: true } }) : [],
  ]);

  const counts: Record<ReportStatus, number> = { OPEN: 0, RESOLVED: 0, DISMISSED: 0 };
  for (const g of [...contentCounts, ...chatCounts]) counts[g.status] += g._count._all;
  const total = counts[status];

  const chatById = new Map(chat.map((r) => [r.id, r]));
  const rows = [
    ...content,
    ...chat.map((r) => ({
      ...r,
      kind: "CHAT_MESSAGE" as const,
      commentId: r.messageId,
      resolution: null,
      snapshot: null,
      reportedUserId: null,
      reportedName: null,
      url: `/chatrooms/${r.message.room.slug}`,
    })),
  ]
    .sort((x, y) => (x.createdAt.getTime() - y.createdAt.getTime()) * (orderBy.createdAt === "asc" ? 1 : -1))
    .slice((page - 1) * perPage, take);

  const idsOf = (k: ReportKind) => [...new Set(rows.filter((r) => r.kind === k).map((r) => r.commentId))];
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
  // Still there to be removed?
  const [messages, gratitudePosts, members, streams, liveComments, classMessages] = await Promise.all([
    prisma.directMessage.findMany({ where: { id: { in: idsOf("DIRECT_MESSAGE") }, deletedAt: null }, select: { id: true } }),
    prisma.gratitudeEntry.findMany({ where: { id: { in: idsOf("GRATITUDE_POST") }, status: "APPROVED" }, select: { id: true } }),
    prisma.user.findMany({ where: { id: { in: idsOf("MEMBER") } }, select: { id: true } }),
    prisma.liveStream.findMany({ where: { id: { in: idsOf("LIVE_STREAM") }, status: { not: "ENDED" } }, select: { id: true } }),
    prisma.liveComment.findMany({ where: { id: { in: idsOf("LIVE_COMMENT") }, removedAt: null }, select: { id: true } }),
    prisma.classMessage.findMany({ where: { id: { in: idsOf("CLASS_MESSAGE") } }, select: { id: true, hiddenAt: true, session: { select: { courseId: true } } } }),
  ]);
  const live = new Set([...messages, ...gratitudePosts, ...members, ...streams, ...liveComments, ...classMessages.filter((m) => !m.hiddenAt)].map((x) => x.id));
  // Class chat reports open the course in Admin → Education.
  const courseOfMessage = new Map(classMessages.map((m) => [m.id, m.session.courseId]));

  for (const r of rows) {
    const c = chatById.get(r.id)?.message;
    if (c) {
      found.set(`CHAT_MESSAGE:${c.id}`, {
        comment: {
          body: preview(c.body),
          authorId: c.authorId,
          authorName: c.authorNameSnapshot,
          isAnonymous: c.isAnonymous,
          status: c.status === "REMOVED" ? "REMOVED" : "PUBLISHED",
          createdAt: c.createdAt.toISOString(),
          photos: parseAttachments(c.attachments).map((a) => a.url),
        },
        target: { ...empty, kind: "CHAT_MESSAGE", title: c.room.name },
      });
    } else if (r.snapshot !== null) {
      found.set(`${r.kind}:${r.commentId}:${r.id}`, {
        comment: {
          body: r.snapshot,
          authorId: r.reportedUserId,
          authorName: r.reportedName ?? "Member",
          isAnonymous: false,
          status: !REMOVABLE.includes(r.kind) || live.has(r.commentId) ? "PUBLISHED" : "REMOVED",
          createdAt: r.createdAt.toISOString(),
        },
        target: { ...empty, kind: r.kind, title: null },
      });
    }
  }
  const reporterName = new Map(reporters.map((u) => [u.id, u.displayName]));
  const adminName = new Map(admins.map((a) => [a.id, a.displayName]));

  return {
    items: rows.map((r) => {
      const hit = found.get(`${r.kind}:${r.commentId}:${r.id}`) ?? found.get(`${r.kind}:${r.commentId}`);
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
        url: r.url,
        adminUrl: adminUrlFor(r.kind, r.commentId, chatById.get(r.id)?.roomId ?? courseOfMessage.get(r.commentId)),
        canRemove: r.status === ReportStatus.OPEN && REMOVABLE.includes(r.kind) && hit?.comment.status === "PUBLISHED",
      };
    }),
    total,
    page,
    perPage,
    totalPages: Math.max(1, Math.ceil(total / perPage)),
    counts,
  };
}

/** `parentId`: the chat room of a chat message, the course of a class chat message. */
function adminUrlFor(kind: ReportKind, id: string, parentId?: string): string | null {
  switch (kind) {
    case "MEMBER": return `/admin/users/${id}`;
    case "EVENT": return `/admin/events/${id}`;
    case "CAMPAIGN": return `/admin/campaigns/${id}`;
    case "PETITION": return "/admin/petitions?status=ALL";
    case "TOWN_HERO": return `/admin/town-heroes?id=${id}`;
    case "CHAT_MESSAGE": return parentId ? `/admin/chatrooms/${parentId}` : null;
    case "LIVE_STREAM":
    case "LIVE_COMMENT": return "/admin/live";
    case "CLASS_MESSAGE": return parentId ? `/admin/education/courses/${parentId}` : null;
    case "GROUP": return "/admin/groups?status=APPROVED";
    default: return null;
  }
}

/** A reported chat message. Removing it closes every report on it. */
async function closeChatReport(input: {
  adminId: string;
  id: string;
  action: "resolve" | "dismiss";
  removeComment?: boolean;
}): Promise<{ ok: true; status: ReportStatus; commentRemoved: boolean; closed: number } | null> {
  const report = await prisma.chatMessageReport.findUnique({ where: { id: input.id }, include: { message: true } });
  if (!report) return null;
  if (report.status !== ReportStatus.OPEN) throw new CommentReportError("This report is already closed", 409);
  const status = input.action === "dismiss" ? ReportStatus.DISMISSED : ReportStatus.RESOLVED;
  const open = { messageId: report.messageId, status: ReportStatus.OPEN };
  const closed = input.removeComment ? await prisma.chatMessageReport.count({ where: open }) : 1;
  if (input.removeComment) await moderateMessage(report.messageId, "remove");
  await prisma.chatMessageReport.update({
    where: { id: report.id },
    data: { status, resolvedById: input.adminId, resolvedAt: new Date(), openMessageId: null },
  });
  // Removing the message already told every reporter on it (chat-admin's moderateMessage).
  if (!input.removeComment) await tellReporters([report.reporterId], "kept");
  // Its author had deleted it while it was reported. Nobody upheld the
  // report, so now it goes.
  if (!input.removeComment && report.message.removedReason === AUTHOR_DELETED && !(await prisma.chatMessageReport.count({ where: open }))) {
    await prisma.chatMessage.delete({ where: { id: report.messageId } });
  }
  return { ok: true, status, commentRemoved: !!input.removeComment, closed };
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
  if (input.removeComment && input.action !== "resolve") {
    throw new CommentReportError("removeComment only goes with resolve", 400);
  }
  const report = await prisma.contentCommentReport.findUnique({ where: { id: input.id } });
  if (!report) {
    const chat = await closeChatReport(input);
    if (!chat) throw new CommentReportError("Report not found", 404);
    await logAdminAction({
      adminId: input.adminId,
      action: input.action === "dismiss" ? AdminAction.REPORT_DISMISSED : AdminAction.REPORT_RESOLVED,
      targetUserId: null,
      reason: input.resolution?.trim().slice(0, 2000) || null,
      meta: { chatReportId: input.id, commentRemoved: chat.commentRemoved, closed: chat.closed },
    });
    return chat;
  }
  if (report.status !== ReportStatus.OPEN) throw new CommentReportError("This report is already closed", 409);

  const resolution = input.resolution?.trim().slice(0, 2000) || null;
  let commentRemoved = false;
  if (input.removeComment) {
    commentRemoved = await removeReported(input.adminId, report.kind, report.commentId, resolution);
  }

  const status = input.action === "dismiss" ? ReportStatus.DISMISSED : ReportStatus.RESOLVED;
  // They have left since and the report came to nothing: forget them.
  const forget =
    status === ReportStatus.DISMISSED && report.reportedUserId && !(await prisma.user.count({ where: { id: report.reportedUserId } }))
      ? { snapshot: null, reportedName: null }
      : {};
  const data = { status, resolvedById: input.adminId, resolvedAt: new Date(), resolution, openKey: null, ...forget };
  // Everyone whose report this closes, read before the rows change.
  const reporters = commentRemoved
    ? (await prisma.contentCommentReport.findMany({ where: { kind: report.kind, commentId: report.commentId, status: ReportStatus.OPEN }, select: { reporterId: true } })).map((r) => r.reporterId)
    : [report.reporterId];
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
  await tellReporters(reporters, commentRemoved ? "acted" : "kept");

  return { ok: true, status, commentRemoved, closed };
}

/** Returns false when the comment is already gone (nothing to remove). */
async function removeReported(adminId: string, kind: ContentCommentKind, commentId: string, reason: string | null): Promise<boolean> {
  if (!REMOVABLE.includes(kind)) throw new CommentReportError("Open its own page to take this down.", 400);
  if (kind === "DIRECT_MESSAGE") {
    return removeMessage(commentId);
  }
  if (kind === "GRATITUDE_POST") {
    if (!(await prisma.gratitudeEntry.count({ where: { id: commentId } }))) return false;
    await moderateGratitude(adminId, commentId, "reject", reason ?? undefined);
    return true;
  }
  if (kind === "MEMBER") {
    // Clears what they wrote and uploaded on their profile. Their name and
    // account are changed from the member's own admin page.
    const u = await prisma.user.findUnique({ where: { id: commentId }, select: { avatarUrl: true, coverUrl: true } });
    if (!u) return false;
    await prisma.user.update({ where: { id: commentId }, data: { bio: null, location: null, avatarUrl: null, coverUrl: null } });
    await deleteMediaByUrls([u.avatarUrl, u.coverUrl], { ownerId: commentId });
    return true;
  }
  if (kind === "LIVE_STREAM") {
    const s = await prisma.liveStream.findUnique({ where: { id: commentId }, select: { status: true } });
    if (!s || s.status === "ENDED") return false;
    await endStream(commentId, "ADMIN", reason ?? "Taken off air after a report.");
    // Removed after a report: its recording goes too.
    const { withdrawRecording } = await import("./live-streams");
    await withdrawRecording(commentId);
    return true;
  }
  if (kind === "CLASS_MESSAGE") {
    const n = await prisma.classMessage.updateMany({ where: { id: commentId, hiddenAt: null }, data: { hiddenAt: new Date() } });
    return n.count > 0;
  }
  if (kind === "LIVE_COMMENT") {
    const n = await prisma.liveComment.updateMany({
      where: { id: commentId, removedAt: null },
      data: { removedAt: new Date(), removedBy: "ADMIN", removedReason: reason },
    });
    return n.count > 0;
  }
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

/** `only`: just these kinds (reportKindsFor); true is the broadcast kinds. */
export async function openCommentReportCount(only: boolean | readonly ReportKind[] = false): Promise<number> {
  const kinds = only === true ? LIVE_REPORT_KINDS : only === false ? null : only;
  if (kinds) {
    return prisma.contentCommentReport.count({
      where: { status: ReportStatus.OPEN, kind: { in: kinds.filter((k): k is ContentCommentKind => k !== "CHAT_MESSAGE") } },
    });
  }
  const [content, chat] = await Promise.all([
    prisma.contentCommentReport.count({ where: { status: ReportStatus.OPEN } }),
    prisma.chatMessageReport.count({ where: { status: ReportStatus.OPEN } }),
  ]);
  return content + chat;
}

/** The kind of a report, for checking an admin may close it (null: a chat-message report or none). */
export async function reportKindOf(id: string): Promise<ReportKind | null> {
  const r = await prisma.contentCommentReport.findUnique({ where: { id }, select: { kind: true } });
  if (r) return r.kind;
  const chat = await prisma.chatMessageReport.findUnique({ where: { id }, select: { id: true } });
  return chat ? "CHAT_MESSAGE" : null;
}
