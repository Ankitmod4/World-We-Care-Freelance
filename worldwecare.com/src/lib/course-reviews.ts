/**
 * Education, part 7: reviews and ratings (docs/features/education.md).
 *
 * Who can review: an account that has had a place on the course (still
 * enrolled, or left it), once at least one of its classes has taken
 * place. A student the teacher removed can't. One review per account per
 * course: a parent reviews for their family. 1 to 5 stars and an
 * optional comment, which can be changed or deleted.
 *
 * The teacher can reply in public. The Education team can hide a review
 * (with a reason); hidden reviews aren't shown or counted. Course ratings
 * are recounted from the visible reviews, never incremented, and a
 * teacher's rating is the average over all their courses' reviews.
 */

import { prisma } from "./db";
import { containsBannedWord, getMasker } from "./banned-words";
import { createUserNotification } from "./notifications";
import { logAdminAction } from "./admin-action-log";
import { EducationError } from "./teachers";
import { findCourseRef, teacherCourse } from "./course-access";

export const REVIEW_LIMITS = { bodyMax: 2000, replyMax: 1500 } as const;

export interface RatingSummary {
  /** 1 decimal, or null with no reviews. */
  average: number | null;
  count: number;
}

export interface CourseReviewDto {
  id: string;
  rating: number;
  body: string | null;
  author: { id: string; name: string; avatarUrl: string | null };
  createdAt: string;
  updatedAt: string;
  reply: string | null;
  repliedAt: string | null;
  mine: boolean;
}

export interface CourseReviewsResult {
  summary: RatingSummary & { breakdown: number[] };
  items: CourseReviewDto[];
  nextCursor: string | null;
  /** The viewer's own review, or null. */
  mine: CourseReviewDto | null;
  /** Null when the viewer can write (or change) a review; otherwise why not. */
  reviewBlockedReason: string | null;
  isTeacher: boolean;
}

export function ratingOf(count: number, sum: number): RatingSummary {
  return { average: count ? Math.round((sum / count) * 10) / 10 : null, count };
}

export async function recount(courseId: string): Promise<void> {
  const agg = await prisma.courseReview.aggregate({
    where: { courseId, hiddenAt: null },
    _count: { _all: true },
    _sum: { rating: true },
  });
  await prisma.course.update({ where: { id: courseId }, data: { ratingCount: agg._count._all, ratingSum: agg._sum.rating ?? 0, ratingAvg: agg._count._all ? (agg._sum.rating ?? 0) / agg._count._all : 0 } });
}

/** Teachers' ratings over all their courses' visible reviews. */
export async function teacherRatings(teacherIds: string[]): Promise<Map<string, RatingSummary>> {
  if (!teacherIds.length) return new Map();
  const rows = await prisma.courseReview.groupBy({
    by: ["teacherId"],
    where: { teacherId: { in: teacherIds }, hiddenAt: null },
    _count: { _all: true },
    _sum: { rating: true },
  });
  return new Map(rows.map((r) => [r.teacherId, ratingOf(r._count._all, r._sum.rating ?? 0)]));
}

/** Why this account can't review the course, or null. */
async function reviewBlock(course: { id: string; teacherId: string }, userId: string | null): Promise<string | null> {
  if (!userId) return "Sign in to review this course.";
  if (course.teacherId === userId) return "You can't review your own course.";
  const rows = await prisma.courseEnrollment.findMany({ where: { courseId: course.id, studentId: userId }, select: { id: true, status: true } });
  if (!rows.length) return "Only students who took this course can review it.";
  if (rows.every((r) => r.status === "REMOVED")) return "The teacher removed you from this course.";
  // A group class, or one of their own booked one-to-ones (not someone else's).
  const held = await prisma.courseSession.count({
    where: {
      courseId: course.id,
      status: { not: "CANCELLED" },
      startsAt: { lt: new Date() },
      OR: [{ enrollmentId: null }, { enrollmentId: { in: rows.map((r) => r.id) } }],
    },
  });
  if (!held) return "You can review the course once its first class has taken place.";
  return null;
}

type ReviewRow = {
  id: string;
  rating: number;
  body: string | null;
  reply: string | null;
  repliedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  userId: string;
  user: { displayName: string; avatarUrl: string | null };
};

const ROW = {
  id: true,
  rating: true,
  body: true,
  reply: true,
  repliedAt: true,
  createdAt: true,
  updatedAt: true,
  userId: true,
  user: { select: { displayName: true, avatarUrl: true } },
} as const;

function toDto(r: ReviewRow, viewerId: string | null, mask: (s: string) => string): CourseReviewDto {
  return {
    id: r.id,
    rating: r.rating,
    body: r.body ? mask(r.body) : null,
    author: { id: r.userId, name: r.user.displayName, avatarUrl: r.user.avatarUrl },
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    reply: r.reply ? mask(r.reply) : null,
    repliedAt: r.repliedAt?.toISOString() ?? null,
    mine: !!viewerId && r.userId === viewerId,
  };
}

export async function listReviews(idOrSlug: string, viewerId: string | null, cursor?: string | null): Promise<CourseReviewsResult> {
  const c = await findCourseRef(idOrSlug);
  const take = 20;
  const offset = cursor && /^o:\d{1,6}$/.test(cursor) ? Number(cursor.slice(2)) : 0;
  const [rows, groups, mineRow, block, mask] = await Promise.all([
    prisma.courseReview.findMany({
      where: { courseId: c.id, hiddenAt: null },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: offset,
      take: take + 1,
      select: ROW,
    }),
    prisma.courseReview.groupBy({ by: ["rating"], where: { courseId: c.id, hiddenAt: null }, _count: { _all: true } }),
    viewerId ? prisma.courseReview.findUnique({ where: { courseId_userId: { courseId: c.id, userId: viewerId } }, select: { ...ROW, hiddenAt: true } }) : null,
    reviewBlock(c, viewerId),
    getMasker(),
  ]);
  const breakdown = [1, 2, 3, 4, 5].map((n) => groups.find((g) => g.rating === n)?._count._all ?? 0);
  const count = breakdown.reduce((a, b) => a + b, 0);
  const sum = breakdown.reduce((a, b, i) => a + b * (i + 1), 0);
  return {
    summary: { ...ratingOf(count, sum), breakdown },
    items: rows.slice(0, take).map((r) => toDto(r, viewerId, mask)),
    nextCursor: rows.length > take ? `o:${offset + take}` : null,
    // A hidden review still belongs to its author: they see it, so they know to change it.
    mine: mineRow ? toDto(mineRow, viewerId, (s) => s) : null,
    reviewBlockedReason: block,
    isTeacher: !!viewerId && c.teacherId === viewerId,
  };
}

function cleanRating(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 5) throw new EducationError("Choose from 1 to 5 stars.");
  return n;
}

function cleanText(v: unknown, max: number, field: string): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== "string") throw new EducationError(`${field} must be text.`);
  const s = v.trim();
  if (s.length > max) throw new EducationError(`Keep the ${field.toLowerCase()} under ${max} characters.`);
  return s || null;
}

/** Write or change the viewer's review. */
export async function saveReview(idOrSlug: string, user: { id: string; displayName: string }, input: { rating?: unknown; body?: unknown }) {
  const c = await findCourseRef(idOrSlug);
  const block = await reviewBlock(c, user.id);
  if (block) throw new EducationError(block, 403);
  const rating = cleanRating(input.rating);
  const body = cleanText(input.body, REVIEW_LIMITS.bodyMax, "Review");
  if (body && (await containsBannedWord(body))) throw new EducationError("Please reword your review.");
  const where = { courseId_userId: { courseId: c.id, userId: user.id } };
  const before = await prisma.courseReview.findUnique({ where, select: { id: true } });
  await prisma.courseReview.upsert({
    where,
    create: { courseId: c.id, teacherId: c.teacherId, userId: user.id, rating, body },
    // A hidden review stays hidden when changed; the Education team sees it was edited and can show it again.
    update: { rating, body },
  });
  await recount(c.id);
  if (!before) {
    await createUserNotification({
      userId: c.teacherId,
      type: "COURSE_UPDATE",
      title: `${user.displayName} rated "${c.title.slice(0, 60)}" ${rating} star${rating === 1 ? "" : "s"}`,
      body: body ? body.slice(0, 140) : null,
      actionUrl: `/education/courses/${c.slug}#reviews`,
    });
  }
  return listReviews(c.id, user.id);
}

export async function deleteMyReview(idOrSlug: string, userId: string) {
  const c = await findCourseRef(idOrSlug);
  await prisma.courseReview.deleteMany({ where: { courseId: c.id, userId } });
  await recount(c.id);
  return listReviews(c.id, userId);
}

/** The teacher's public reply; empty removes it. */
export async function replyToReview(idOrSlug: string, reviewId: string, teacherId: string, rawReply: unknown) {
  const c = await teacherCourse(idOrSlug, teacherId);
  const r = await prisma.courseReview.findFirst({ where: { id: reviewId, courseId: c.id }, select: { id: true, userId: true, reply: true } });
  if (!r) throw new EducationError("That review isn't there any more.", 404);
  const reply = cleanText(rawReply, REVIEW_LIMITS.replyMax, "Reply");
  if (reply && (await containsBannedWord(reply))) throw new EducationError("Please reword your reply.");
  await prisma.courseReview.update({ where: { id: r.id }, data: { reply, repliedAt: reply ? new Date() : null } });
  if (reply && !r.reply) {
    await createUserNotification({
      userId: r.userId,
      type: "COURSE_UPDATE",
      title: `The teacher replied to your review of "${c.title.slice(0, 60)}"`,
      body: reply.slice(0, 140),
      actionUrl: `/education/courses/${c.slug}#reviews`,
    });
  }
  return listReviews(c.id, teacherId);
}

/* ── Education team ─────────────────────────────────────────── */

export async function listReviewsAdmin(courseId: string) {
  const rows = await prisma.courseReview.findMany({
    where: { courseId },
    orderBy: { createdAt: "desc" },
    take: 300,
    select: { ...ROW, hiddenAt: true, hiddenReason: true },
  });
  return rows.map((r) => ({
    ...toDto(r, null, (s) => s),
    hiddenAt: r.hiddenAt?.toISOString() ?? null,
    hiddenReason: r.hiddenReason,
    /** Changed by its author after it was hidden: worth another look. */
    editedSinceHidden: !!r.hiddenAt && r.updatedAt.getTime() > r.hiddenAt.getTime() + 1000,
  }));
}

export async function setReviewHidden(admin: { id: string }, courseId: string, reviewId: string, hide: boolean, rawReason: unknown) {
  const r = await prisma.courseReview.findFirst({
    where: { id: reviewId, courseId },
    select: { id: true, userId: true, hiddenAt: true, course: { select: { title: true, slug: true } } },
  });
  if (!r) throw new EducationError("That review isn't there any more.", 404);
  const reason = typeof rawReason === "string" ? rawReason.trim().slice(0, 500) : "";
  if (hide && reason.length < 3) throw new EducationError("Give a reason. The member who wrote it is told.");
  if (hide === !!r.hiddenAt) return listReviewsAdmin(courseId);
  await prisma.courseReview.update({
    where: { id: r.id },
    data: hide ? { hiddenAt: new Date(), hiddenReason: reason } : { hiddenAt: null, hiddenReason: null },
  });
  await recount(courseId);
  await logAdminAction({
    adminId: admin.id,
    action: hide ? "COURSE_REVIEW_HIDDEN" : "COURSE_REVIEW_RESTORED",
    targetUserId: r.userId,
    reason: hide ? reason : null,
    meta: { courseId, reviewId: r.id },
  });
  if (hide) {
    await createUserNotification({
      userId: r.userId,
      type: "COURSE_UPDATE",
      title: `Your review of "${r.course.title.slice(0, 60)}" was hidden`,
      body: `${reason} You can change it, and the team can then show it again.`,
      actionUrl: `/education/courses/${r.course.slug}#reviews`,
    });
  }
  return listReviewsAdmin(courseId);
}
