/**
 * Education, admin side: reviewing courses (education.manage).
 *
 * Every new course is reviewed before it is published (question 5.8,
 * see docs/features/education.md). An admin can publish it, send it
 * back with a note, take a published course down (with a reason;
 * students are told), or restore it.
 */

import type { CourseStatus, Prisma } from "@prisma/client";
import { prisma } from "./db";
import { logAdminAction } from "./admin-action-log";
import { listMaterialsAdmin } from "./course-materials";
import { createManyUserNotifications, createUserNotification } from "./notifications";
import { EducationError } from "./teachers";

export const COURSE_ADMIN_FILTERS = ["PENDING", "PUBLISHED", "REJECTED", "ARCHIVED", "REMOVED", "DRAFT", "ALL"] as const;
export type CourseAdminFilter = (typeof COURSE_ADMIN_FILTERS)[number];

export function isCourseAdminFilter(v: unknown): v is CourseAdminFilter {
  return typeof v === "string" && (COURSE_ADMIN_FILTERS as readonly string[]).includes(v);
}

export async function listCoursesAdmin(q: { filter?: unknown; q?: unknown; page?: number; perPage?: number }) {
  const filter: CourseAdminFilter = isCourseAdminFilter(q.filter) ? q.filter : "PENDING";
  const text = typeof q.q === "string" ? q.q.trim().slice(0, 100) : "";
  const base: Prisma.CourseWhereInput = text
    ? { OR: [{ title: { contains: text } }, { summary: { contains: text } }, { teacherNameSnapshot: { contains: text } }] }
    : {};
  const statusWhere = (f: CourseAdminFilter): Prisma.CourseWhereInput => (f === "ALL" ? {} : { status: f as CourseStatus });
  const perPage = Math.min(100, Math.max(1, q.perPage ?? 25));
  const page = Math.max(1, q.page ?? 1);
  const where = { ...base, ...statusWhere(filter) };
  const [rows, total, counts] = await Promise.all([
    prisma.course.findMany({
      where,
      orderBy: filter === "PENDING" ? { submittedAt: "asc" } : { updatedAt: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
      select: {
        id: true, slug: true, title: true, summary: true, status: true, audience: true, level: true, language: true,
        teacherId: true, teacherNameSnapshot: true, sessionCount: true, enrollmentCount: true,
        submittedAt: true, publishedAt: true, updatedAt: true,
        category: { select: { name: true, emoji: true } },
      },
    }),
    prisma.course.count({ where }),
    Promise.all(COURSE_ADMIN_FILTERS.map(async (f) => [f, await prisma.course.count({ where: { ...base, ...statusWhere(f) } })] as const)),
  ]);
  return {
    filter,
    counts: Object.fromEntries(counts) as Record<CourseAdminFilter, number>,
    total,
    page,
    perPage,
    items: rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      title: r.title,
      summary: r.summary,
      status: r.status,
      audience: r.audience,
      level: r.level,
      language: r.language,
      category: r.category,
      teacher: { id: r.teacherId, name: r.teacherNameSnapshot },
      sessionCount: r.sessionCount,
      enrollmentCount: r.enrollmentCount,
      submittedAt: r.submittedAt?.toISOString() ?? null,
      publishedAt: r.publishedAt?.toISOString() ?? null,
      updatedAt: r.updatedAt.toISOString(),
    })),
  };
}

export async function pendingCourseCount(): Promise<number> {
  return prisma.course.count({ where: { status: "PENDING" } });
}

export type CourseDecision = "approve" | "reject" | "remove" | "restore";

export function allowedCourseDecisions(status: CourseStatus): CourseDecision[] {
  switch (status) {
    case "PENDING":
      return ["approve", "reject"];
    case "PUBLISHED":
    case "ARCHIVED":
      return ["remove"];
    case "REMOVED":
      return ["restore"];
    default:
      return [];
  }
}

export async function getCourseAdmin(id: string) {
  const c = await prisma.course.findUnique({
    where: { id },
    include: {
      category: { select: { id: true, name: true, emoji: true } },
      sessions: { orderBy: { startsAt: "asc" }, take: 200 },
    },
  });
  if (!c) throw new EducationError("That course isn't there.", 404);
  const [teacherApp, enrollments, childEnrollments, logs, materials] = await Promise.all([
    prisma.verificationApplication.findUnique({
      where: { userId_kind: { userId: c.teacherId, kind: "TEACHER" } },
      select: { id: true, status: true, details: true, decidedAt: true },
    }),
    prisma.courseEnrollment.groupBy({ by: ["status"], where: { courseId: id }, _count: { _all: true } }),
    prisma.courseEnrollment.count({ where: { courseId: id, status: "ACTIVE", studentProfileId: { not: null } } }),
    prisma.adminActionLog.findMany({
      where: { meta: { path: "$.courseId", equals: id } },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, action: true, reason: true, createdAt: true, admin: { select: { displayName: true } } },
    }),
    listMaterialsAdmin(id),
  ]);
  const d = (teacherApp?.details && typeof teacherApp.details === "object" ? teacherApp.details : {}) as Record<string, unknown>;
  return {
    item: {
      id: c.id,
      slug: c.slug,
      title: c.title,
      summary: c.summary,
      description: c.description,
      language: c.language,
      level: c.level,
      audience: c.audience,
      coverUrl: c.coverUrl,
      maxStudents: c.maxStudents,
      timezone: c.timezone,
      status: c.status,
      reviewNote: c.reviewNote,
      category: c.category,
      teacher: { id: c.teacherId, name: c.teacherNameSnapshot },
      sessionCount: c.sessionCount,
      enrollmentCount: c.enrollmentCount,
      submittedAt: c.submittedAt?.toISOString() ?? null,
      publishedAt: c.publishedAt?.toISOString() ?? null,
      reviewedAt: c.reviewedAt?.toISOString() ?? null,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    },
    teacherVerification: teacherApp
      ? {
          id: teacherApp.id,
          status: teacherApp.status,
          worksWithChildren: d.worksWithChildren === true,
          subjects: typeof d.subjects === "string" ? d.subjects : null,
          decidedAt: teacherApp.decidedAt?.toISOString() ?? null,
        }
      : null,
    sessions: c.sessions.map((s) => ({
      id: s.id,
      title: s.title,
      startsAt: s.startsAt.toISOString(),
      durationMin: s.durationMin,
      // Same rule as the member side: a scheduled class whose end has passed is done.
      status:
        s.status === "SCHEDULED" && s.startsAt.getTime() + s.durationMin * 60_000 < Date.now()
          ? ("COMPLETED" as const)
          : s.status,
      cancelledReason: s.cancelledReason,
    })),
    enrollments: Object.fromEntries(enrollments.map((e) => [e.status, e._count._all])) as Record<string, number>,
    /** Active enrolments that are children enrolled by a parent. */
    childEnrollments,
    /** Learning material (files open with POST …/materials/[id]/link). */
    materials,
    history: logs.map((l) => ({
      id: l.id,
      action: l.action,
      reason: l.reason,
      adminName: l.admin?.displayName ?? "Deleted admin",
      createdAt: l.createdAt.toISOString(),
    })),
    actions: allowedCourseDecisions(c.status),
  };
}

export async function decideCourse(admin: { id: string }, id: string, decision: unknown, rawReason: unknown) {
  const c = await prisma.course.findUnique({ where: { id } });
  if (!c) throw new EducationError("That course isn't there.", 404);
  if (typeof decision !== "string" || !(allowedCourseDecisions(c.status) as string[]).includes(decision)) {
    throw new EducationError("That action isn't available for this course.");
  }
  const reason = typeof rawReason === "string" && rawReason.trim() ? rawReason.trim().slice(0, 2000) : null;
  if ((decision === "reject" || decision === "remove") && (!reason || reason.length < 5)) {
    throw new EducationError("Tell the teacher why (at least 5 characters).");
  }
  const now = new Date();
  const meta = { courseId: id, from: c.status };
  const link = `/education/courses/${c.slug}`;
  switch (decision as CourseDecision) {
    case "approve":
      await prisma.course.update({
        where: { id },
        data: { status: "PUBLISHED", publishedAt: c.publishedAt ?? now, reviewedAt: now, reviewedById: admin.id, reviewNote: null },
      });
      await logAdminAction({ adminId: admin.id, action: "COURSE_APPROVED", targetUserId: c.teacherId, meta: { ...meta, to: "PUBLISHED" } });
      await createUserNotification({
        userId: c.teacherId,
        type: "COURSE_UPDATE",
        title: `"${c.title.slice(0, 60)}" is published`,
        body: "Students can find it and enrol now.",
        actionUrl: link,
      });
      break;
    case "reject":
      await prisma.course.update({ where: { id }, data: { status: "REJECTED", reviewedAt: now, reviewedById: admin.id, reviewNote: reason } });
      await logAdminAction({ adminId: admin.id, action: "COURSE_REJECTED", targetUserId: c.teacherId, reason, meta: { ...meta, to: "REJECTED" } });
      await createUserNotification({
        userId: c.teacherId,
        type: "COURSE_UPDATE",
        title: `"${c.title.slice(0, 60)}" needs changes`,
        body: reason,
        actionUrl: `/education/teach/${c.id}`,
      });
      break;
    case "remove": {
      await prisma.course.update({ where: { id }, data: { status: "REMOVED", reviewedAt: now, reviewedById: admin.id, reviewNote: reason } });
      await logAdminAction({ adminId: admin.id, action: "COURSE_REMOVED", targetUserId: c.teacherId, reason, meta: { ...meta, to: "REMOVED" } });
      await createUserNotification({
        userId: c.teacherId,
        type: "COURSE_UPDATE",
        title: `"${c.title.slice(0, 60)}" was taken down`,
        body: reason,
        actionUrl: `/education/teach/${c.id}`,
      });
      const students = await prisma.courseEnrollment.findMany({ where: { courseId: id, status: "ACTIVE" }, select: { studentId: true } });
      await createManyUserNotifications(
        students.map((s) => s.studentId),
        { type: "COURSE_UPDATE", title: `"${c.title.slice(0, 60)}" is no longer available`, body: "It was taken down by the Education team.", actionUrl: "/education", email: { label: "Find another course" } },
      );
      // Paid places are refunded in full (question 1.5's suggestion: a course
      // that won't go ahead is refunded automatically). A refund Stripe refuses
      // is left for the Finance team, who are told.
      const paid = await prisma.courseEnrollment.findMany({
        where: { courseId: id, status: "ACTIVE", paidDonationId: { not: null } },
        select: { paidDonationId: true },
      });
      if (paid.length) {
        const { refundDonation } = await import("./donations");
        let failed = 0;
        for (const p of paid) {
          await refundDonation(p.paidDonationId!, admin.id, { reason: `The course "${c.title.slice(0, 60)}" was taken down.` }).catch(() => {
            failed += 1;
          });
        }
        if (failed) {
          const { createForAdminsAllowed } = await import("./admin-notifications");
          await createForAdminsAllowed("finance.donations", {
            type: "SUPPORT_TICKET",
            title: `${failed} refund(s) for a removed course didn't go through`,
            message: `"${c.title.slice(0, 60)}". Refund them from Donations.`,
            actionUrl: "/admin/donations",
          }).catch(() => undefined);
        }
      }
      break;
    }
    case "restore":
      await prisma.course.update({ where: { id }, data: { status: c.publishedAt ? "PUBLISHED" : "PENDING", reviewNote: null, reviewedAt: now, reviewedById: admin.id } });
      await logAdminAction({ adminId: admin.id, action: "COURSE_RESTORED", targetUserId: c.teacherId, reason, meta: { ...meta, to: c.publishedAt ? "PUBLISHED" : "PENDING" } });
      await createUserNotification({
        userId: c.teacherId,
        type: "COURSE_UPDATE",
        title: `"${c.title.slice(0, 60)}" was restored`,
        actionUrl: link,
      });
      break;
  }
  return getCourseAdmin(id);
}
