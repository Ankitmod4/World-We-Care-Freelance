/**
 * Recent course reviews across every course, for the Education team
 * (education.manage). The per-course list, and hiding / restoring one,
 * are in src/lib/course-reviews.ts (listReviewsAdmin, setReviewHidden).
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "./db";

export const RECENT_REVIEW_FILTERS = ["ALL", "HIDDEN"] as const;
export type RecentReviewFilter = (typeof RECENT_REVIEW_FILTERS)[number];

export interface RecentReviewAdmin {
  id: string;
  rating: number;
  body: string | null;
  author: { id: string; name: string; avatarUrl: string | null };
  course: { id: string; slug: string; title: string };
  createdAt: string;
  updatedAt: string;
  reply: string | null;
  repliedAt: string | null;
  hiddenAt: string | null;
  hiddenReason: string | null;
  /** Changed by its author after it was hidden: worth another look. */
  editedSinceHidden: boolean;
}

export async function listRecentReviewsAdmin(q: { filter?: string | null; q?: string | null; page?: number; perPage?: number }) {
  const filter: RecentReviewFilter = q.filter === "HIDDEN" ? "HIDDEN" : "ALL";
  const text = (q.q ?? "").trim().slice(0, 100);
  const perPage = Math.min(100, Math.max(1, q.perPage ?? 25));
  const page = Math.max(1, q.page ?? 1);
  const base: Prisma.CourseReviewWhereInput = text
    ? { OR: [{ body: { contains: text } }, { course: { title: { contains: text } } }, { user: { displayName: { contains: text } } }] }
    : {};
  const byFilter = (f: RecentReviewFilter): Prisma.CourseReviewWhereInput => (f === "HIDDEN" ? { ...base, hiddenAt: { not: null } } : base);
  const where = byFilter(filter);
  const [rows, total, all, hidden] = await Promise.all([
    prisma.courseReview.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * perPage,
      take: perPage,
      select: {
        id: true,
        rating: true,
        body: true,
        reply: true,
        repliedAt: true,
        hiddenAt: true,
        hiddenReason: true,
        createdAt: true,
        updatedAt: true,
        user: { select: { id: true, displayName: true, avatarUrl: true } },
        course: { select: { id: true, slug: true, title: true } },
      },
    }),
    prisma.courseReview.count({ where }),
    prisma.courseReview.count({ where: byFilter("ALL") }),
    prisma.courseReview.count({ where: byFilter("HIDDEN") }),
  ]);
  return {
    filter,
    counts: { ALL: all, HIDDEN: hidden } as Record<RecentReviewFilter, number>,
    total,
    page,
    perPage,
    items: rows.map(
      (r): RecentReviewAdmin => ({
        id: r.id,
        rating: r.rating,
        body: r.body,
        author: { id: r.user.id, name: r.user.displayName, avatarUrl: r.user.avatarUrl },
        course: r.course,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
        reply: r.reply,
        repliedAt: r.repliedAt?.toISOString() ?? null,
        hiddenAt: r.hiddenAt?.toISOString() ?? null,
        hiddenReason: r.hiddenReason,
        editedSinceHidden: !!r.hiddenAt && r.updatedAt.getTime() > r.hiddenAt.getTime() + 1000,
      }),
    ),
  };
}
