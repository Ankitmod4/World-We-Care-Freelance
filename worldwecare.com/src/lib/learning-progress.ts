/**
 * Education, part 10: progress, completion, history, children's learning
 * plans and reports, and the teacher's course performance
 * (docs/features/education.md).
 *
 * PROGRESS for one learner in one course, all counted, never stored:
 *   • classes: the course's classes that weren't cancelled; "held" are
 *     those whose end has passed;
 *   • attended: held classes the learner joined (part 4);
 *   • assignments and quizzes set, and how many the learner handed in;
 *   • status: NOT_STARTED until a class has been held, IN_PROGRESS while
 *     classes remain. Once every class has been held: COMPLETED if the
 *     learner attended at least half of them, ENDED otherwise (the course
 *     is over, but they didn't complete it). A course with no classes yet
 *     is NOT_STARTED.
 *   • percent: how far through the course it is (held / classes).
 *   • lessons (lib/course-curriculum): how many the course has and how
 *     many this learner marked done. A SELF_PACED course goes by its
 *     lessons instead of its classes: NOT_STARTED until one is done,
 *     COMPLETED once all of them are, IN_PROGRESS in between; percent is
 *     done / lessons.
 */

import { prisma } from "./db";
import { containsBannedWord } from "./banned-words";
import { EducationError } from "./teachers";
import { ageRange } from "./families";
import { donationMoneyFilter, getPaymentSettings, isLiveMoney } from "./payments";
import { teacherCourse } from "./course-access";
import { ratingOf } from "./course-reviews";

export type CompletionStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "ENDED";

export interface LearnerProgress {
  classesTotal: number;
  classesHeld: number;
  attended: number;
  /** attended / held, 0–100, or null before any class was held. */
  attendanceRate: number | null;
  assignmentsTotal: number;
  assignmentsDone: number;
  /** Average of reviewed work with points, as a percentage, or null. */
  averageScore: number | null;
  status: CompletionStatus;
  /** How far through the course (held / classes; lessons done / lessons for a self-paced course), 0–100. */
  percent: number;
  /** The course's lessons, and how many this learner marked done. */
  lessonsTotal: number;
  lessonsDone: number;
}

/** Progress for enrolments, keyed by enrolment id. */
export async function progressFor(enrollments: Array<{ id: string; courseId: string }>): Promise<Map<string, LearnerProgress>> {
  const out = new Map<string, LearnerProgress>();
  if (!enrollments.length) return out;
  const courseIds = [...new Set(enrollments.map((e) => e.courseId))];
  const ids = enrollments.map((e) => e.id);
  const now = new Date();
  const [sessions, attendance, assignments, subs, lessons, completions, pacing] = await Promise.all([
    prisma.courseSession.findMany({ where: { courseId: { in: courseIds }, status: { not: "CANCELLED" } }, select: { id: true, courseId: true, startsAt: true, durationMin: true, enrollmentId: true } }),
    prisma.courseAttendance.findMany({ where: { enrollmentId: { in: ids }, session: { status: { not: "CANCELLED" } } }, select: { enrollmentId: true, sessionId: true } }),
    prisma.courseAssignment.findMany({ where: { courseId: { in: courseIds } }, select: { id: true, courseId: true, kind: true, maxPoints: true, questions: true } }),
    prisma.assignmentSubmission.findMany({ where: { enrollmentId: { in: ids } }, select: { enrollmentId: true, assignmentId: true, score: true } }),
    prisma.courseLesson.groupBy({ by: ["courseId"], where: { courseId: { in: courseIds } }, _count: { _all: true } }),
    prisma.lessonCompletion.findMany({ where: { enrollmentId: { in: ids } }, select: { enrollmentId: true, lesson: { select: { courseId: true } } } }),
    prisma.course.findMany({ where: { id: { in: courseIds } }, select: { id: true, pacing: true } }),
  ]);
  const lessonsIn = new Map(lessons.map((l) => [l.courseId, l._count._all]));
  const selfPaced = new Set(pacing.filter((c) => c.pacing === "SELF_PACED").map((c) => c.id));
  const held = new Set(sessions.filter((s) => s.startsAt.getTime() + s.durationMin * 60_000 < now.getTime()).map((s) => s.id));
  const maxOf = new Map(assignments.map((a) => [a.id, a.kind === "QUIZ" ? (Array.isArray(a.questions) ? a.questions.length : 0) : a.maxPoints]));
  for (const e of enrollments) {
    // Group classes, plus this learner's own booked one-to-ones (lib/course-booking); never someone else's.
    const mine = sessions.filter((s) => s.courseId === e.courseId && (!s.enrollmentId || s.enrollmentId === e.id));
    const total = mine.length;
    const heldN = mine.filter((s) => held.has(s.id)).length;
    const attended = attendance.filter((a) => a.enrollmentId === e.id && held.has(a.sessionId)).length;
    const set = assignments.filter((a) => a.courseId === e.courseId);
    const done = subs.filter((s) => s.enrollmentId === e.id && set.some((a) => a.id === s.assignmentId));
    const scored = done.filter((s) => s.score !== null && (maxOf.get(s.assignmentId) ?? 0) > 0);
    const averageScore = scored.length
      ? Math.round((scored.reduce((n, s) => n + (s.score ?? 0) / (maxOf.get(s.assignmentId) as number), 0) / scored.length) * 100)
      : null;
    const lessonsTotal = lessonsIn.get(e.courseId) ?? 0;
    const lessonsDone = Math.min(lessonsTotal, completions.filter((c) => c.enrollmentId === e.id && c.lesson.courseId === e.courseId).length);
    if (selfPaced.has(e.courseId)) {
      out.set(e.id, {
        classesTotal: total,
        classesHeld: heldN,
        attended,
        attendanceRate: heldN ? Math.round((attended / heldN) * 100) : null,
        assignmentsTotal: set.length,
        assignmentsDone: done.length,
        averageScore,
        // At your own pace: done when every lesson is done.
        status: lessonsTotal > 0 && lessonsDone >= lessonsTotal ? "COMPLETED" : lessonsDone > 0 ? "IN_PROGRESS" : "NOT_STARTED",
        percent: lessonsTotal ? Math.round((lessonsDone / lessonsTotal) * 100) : 0,
        lessonsTotal,
        lessonsDone,
      });
      continue;
    }
    out.set(e.id, {
      classesTotal: total,
      classesHeld: heldN,
      attended,
      attendanceRate: heldN ? Math.round((attended / heldN) * 100) : null,
      assignmentsTotal: set.length,
      assignmentsDone: done.length,
      averageScore,
      status:
        total === 0 || heldN === 0
          ? "NOT_STARTED"
          : heldN < total
            ? "IN_PROGRESS"
            : attended * 2 >= heldN
              ? "COMPLETED"
              : "ENDED",
      percent: total ? Math.round((heldN / total) * 100) : 0,
      lessonsTotal,
      lessonsDone,
    });
  }
  return out;
}

/* ── history ────────────────────────────────────────────────────── */

/** Every place the account has had (any status) and every payment it made for a course. */
export async function learningHistory(userId: string) {
  const [enrollments, payments, settings] = await Promise.all([
    prisma.courseEnrollment.findMany({
      where: { studentId: userId },
      orderBy: { enrolledAt: "desc" },
      take: 500,
      select: {
        id: true, learnerKey: true, status: true, enrolledAt: true, cancelledAt: true, removedReason: true, paidDonationId: true, courseId: true,
        studentProfile: { select: { name: true } },
        course: { select: { slug: true, title: true, status: true } },
      },
    }),
    prisma.donation.findMany({
      where: { donorUserId: userId, courseId: { not: null }, status: { in: ["SUCCEEDED", "REFUNDED", "DISPUTED"] } },
      orderBy: { createdAt: "desc" },
      take: 500,
      select: { id: true, purpose: true, grossCents: true, netCents: true, refundedCents: true, currency: true, status: true, createdAt: true, succeededAt: true, refundedAt: true, courseId: true, causeTitleSnapshot: true },
    }),
    getPaymentSettings(),
  ]);
  const progress = await progressFor(enrollments.map((e) => ({ id: e.id, courseId: e.courseId })));
  const slugs = new Map(
    (await prisma.course.findMany({ where: { id: { in: [...new Set(payments.map((p) => p.courseId as string))] } }, select: { id: true, slug: true, title: true } })).map((c) => [c.id, c]),
  );
  return {
    currency: settings.currency,
    enrollments: enrollments.map((e) => ({
      id: e.id,
      course: { id: e.courseId, slug: e.course.slug, title: e.course.title, status: e.course.status },
      learner: { key: e.learnerKey, name: e.studentProfile?.name ?? null },
      status: e.status,
      enrolledAt: e.enrolledAt.toISOString(),
      endedAt: e.cancelledAt?.toISOString() ?? null,
      removedReason: e.status === "REMOVED" ? e.removedReason : null,
      paid: !!e.paidDonationId,
      progress: progress.get(e.id) ?? null,
    })),
    payments: payments.map((p) => ({
      id: p.id,
      /** COURSE_FEE (a place) or DONATION (to the teacher). */
      purpose: p.purpose,
      amountCents: p.grossCents,
      // What went back to the payer (stored refunds are the teacher's share).
      refundedCents: p.netCents > 0 ? Math.min(p.grossCents, Math.round((p.grossCents * p.refundedCents) / p.netCents)) : 0,
      currency: p.currency,
      status: p.status,
      at: (p.succeededAt ?? p.createdAt).toISOString(),
      refundedAt: p.refundedAt?.toISOString() ?? null,
      course: p.courseId ? { id: p.courseId, slug: slugs.get(p.courseId)?.slug ?? null, title: slugs.get(p.courseId)?.title ?? p.causeTitleSnapshot ?? "Course" } : null,
    })),
  };
}

/* ── children: plans and reports ───────────────────────────────── */

export interface LearningPlanInput {
  goals?: unknown;
  subjects?: unknown;
  hoursPerWeek?: unknown;
  notes?: unknown;
  /** Let the child's teachers read the plan. Sent on its own, only the switch changes. */
  shared?: unknown;
}

function planText(v: unknown, field: string, max: number): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== "string") throw new EducationError(`${field} must be text.`);
  const s = v.trim();
  if (s.length > max) throw new EducationError(`Keep the ${field.toLowerCase()} under ${max} characters.`);
  return s || null;
}

async function ownChild(parentId: string, childId: string) {
  const c = await prisma.studentProfile.findUnique({ where: { id: childId } });
  if (!c || c.parentId !== parentId) throw new EducationError("That child's profile isn't there.", 404);
  return c;
}

export async function saveLearningPlan(parentId: string, childId: string, input: LearningPlanInput) {
  await ownChild(parentId, childId);
  const shared = typeof input.shared === "boolean" ? input.shared : undefined;
  if (shared !== undefined && ["goals", "subjects", "hoursPerWeek", "notes"].every((k) => !(k in input))) {
    await prisma.studentProfile.update({ where: { id: childId }, data: { planShared: shared } });
    return childReport(parentId, childId);
  }
  const goals = planText(input.goals, "Goals", 3000);
  const subjects = planText(input.subjects, "Subjects", 300);
  const notes = planText(input.notes, "Notes", 3000);
  let hours: number | null = null;
  if (input.hoursPerWeek !== null && input.hoursPerWeek !== undefined && input.hoursPerWeek !== "") {
    const n = typeof input.hoursPerWeek === "number" ? input.hoursPerWeek : Number(input.hoursPerWeek);
    if (!Number.isInteger(n) || n < 1 || n > 60) throw new EducationError("Hours a week go from 1 to 60.");
    hours = n;
  }
  for (const t of [goals, subjects, notes]) if (t && (await containsBannedWord(t))) throw new EducationError("Please reword the plan.");
  await prisma.studentProfile.update({
    where: { id: childId },
    data: { planGoals: goals, planSubjects: subjects, planHoursPerWeek: hours, planNotes: notes, planUpdatedAt: new Date(), ...(shared === undefined ? {} : { planShared: shared }) },
  });
  return childReport(parentId, childId);
}

/** Everything about one child's learning, for their parent: plan, courses with progress, classes, work. */
export async function childReport(parentId: string, childId: string) {
  const child = await ownChild(parentId, childId);
  const enrollments = await prisma.courseEnrollment.findMany({
    where: { studentId: parentId, studentProfileId: child.id },
    orderBy: { enrolledAt: "desc" },
    select: { id: true, status: true, enrolledAt: true, courseId: true, course: { select: { slug: true, title: true, status: true, teacherNameSnapshot: true, teacher: { select: { displayName: true } } } } },
  });
  const active = enrollments.filter((e) => e.status === "ACTIVE");
  const progress = await progressFor(enrollments.map((e) => ({ id: e.id, courseId: e.courseId })));
  const now = new Date();
  const [upcoming, recent, assignments] = await Promise.all([
    prisma.courseSession.findMany({
      where: {
        courseId: { in: active.map((e) => e.courseId) },
        status: "SCHEDULED",
        startsAt: { gt: new Date(now.getTime() - 4 * 3600_000) },
        OR: [{ enrollmentId: null }, { enrollmentId: { in: active.map((e) => e.id) } }],
      },
      orderBy: { startsAt: "asc" },
      take: 30,
      select: { id: true, title: true, startsAt: true, durationMin: true, recorded: true, courseId: true },
    }),
    // The latest held classes, with whether the child joined.
    prisma.courseSession.findMany({
      where: {
        courseId: { in: enrollments.map((e) => e.courseId) },
        status: { not: "CANCELLED" },
        startsAt: { lt: now },
        OR: [{ enrollmentId: null }, { enrollmentId: { in: enrollments.map((e) => e.id) } }],
      },
      orderBy: { startsAt: "desc" },
      take: 40,
      select: { id: true, title: true, startsAt: true, durationMin: true, courseId: true, attendance: { where: { enrollmentId: { in: enrollments.map((e) => e.id) } }, select: { joinedAt: true } } },
    }),
    prisma.courseAssignment.findMany({
      where: { courseId: { in: active.map((e) => e.courseId) } },
      orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
      take: 100,
      select: { id: true, kind: true, title: true, dueAt: true, maxPoints: true, questions: true, courseId: true, submissions: { where: { enrollmentId: { in: active.map((e) => e.id) } }, select: { status: true, score: true, submittedAt: true } } },
    }),
  ]);
  const courseBy = new Map(enrollments.map((e) => [e.courseId, e.course]));
  const ref = (id: string) => ({ id, slug: courseBy.get(id)?.slug ?? "", title: courseBy.get(id)?.title ?? "" });
  const a = ageRange(child.birthYear);
  return {
    child: { id: child.id, name: child.name, birthYear: child.birthYear, ageMin: a.min, ageMax: a.max },
    plan: {
      goals: child.planGoals,
      subjects: child.planSubjects,
      hoursPerWeek: child.planHoursPerWeek,
      notes: child.planNotes,
      /** The child's teachers may read it. */
      shared: child.planShared,
      updatedAt: child.planUpdatedAt?.toISOString() ?? null,
    },
    /** Hours of class booked in the next 7 days, to set against the plan's hours a week. */
    hoursThisWeek: Math.round(
      (upcoming.filter((s) => s.startsAt.getTime() < now.getTime() + 7 * 24 * 3600_000).reduce((n, s) => n + s.durationMin, 0) / 60) * 10,
    ) / 10,
    courses: enrollments.map((e) => ({
      enrollmentId: e.id,
      course: { id: e.courseId, slug: e.course.slug, title: e.course.title, status: e.course.status, teacher: e.course.teacher?.displayName ?? e.course.teacherNameSnapshot },
      status: e.status,
      enrolledAt: e.enrolledAt.toISOString(),
      progress: progress.get(e.id) ?? null,
    })),
    upcoming: upcoming.map((s) => ({ id: s.id, title: s.title, startsAt: s.startsAt.toISOString(), durationMin: s.durationMin, recorded: s.recorded, course: ref(s.courseId) })),
    attendance: recent.map((s) => ({
      id: s.id,
      title: s.title,
      startsAt: s.startsAt.toISOString(),
      ended: s.startsAt.getTime() + s.durationMin * 60_000 < now.getTime(),
      attended: s.attendance.length > 0,
      course: ref(s.courseId),
    })),
    assignments: assignments.map((x) => {
      const sub = x.submissions[0] ?? null;
      return {
        id: x.id,
        kind: x.kind,
        title: x.title,
        dueAt: x.dueAt?.toISOString() ?? null,
        maxPoints: x.kind === "QUIZ" ? (Array.isArray(x.questions) ? x.questions.length : 0) : x.maxPoints,
        course: ref(x.courseId),
        state: sub ? (sub.status === "REVIEWED" ? "REVIEWED" : "SUBMITTED") : x.dueAt && x.dueAt < now ? "MISSED" : "TO_DO",
        score: sub?.score ?? null,
        submittedAt: sub?.submittedAt.toISOString() ?? null,
      };
    }),
  };
}

/* ── the teacher: course performance ───────────────────────────── */

export async function coursePerformance(idOrSlug: string, teacherId: string) {
  const c = await teacherCourse(idOrSlug, teacherId);
  const now = Date.now();
  const [course, enrolments, sessions, assignments, money, settings] = await Promise.all([
    prisma.course.findUnique({ where: { id: c.id }, select: { ratingCount: true, ratingSum: true, enrollmentCount: true } }),
    prisma.courseEnrollment.findMany({ where: { courseId: c.id }, select: { id: true, status: true, learnerKey: true, paidDonationId: true } }),
    prisma.courseSession.findMany({
      where: { courseId: c.id, status: { not: "CANCELLED" } },
      orderBy: { startsAt: "asc" },
      // Attendance of learners still on the course: those who left don't count against today's class size.
      select: {
        id: true,
        title: true,
        startsAt: true,
        durationMin: true,
        enrollmentId: true,
        _count: { select: { attendance: { where: { enrollment: { status: "ACTIVE" } } }, messages: true } },
      },
    }),
    prisma.courseAssignment.findMany({
      where: { courseId: c.id },
      orderBy: { createdAt: "asc" },
      select: { id: true, kind: true, title: true, maxPoints: true, questions: true, submissions: { where: { enrollment: { status: "ACTIVE" } }, select: { status: true, score: true } } },
    }),
    prisma.donation.groupBy({
      by: ["purpose", "status"],
      // What the teacher was credited (after Stripe's fee and any commission),
      // real money only once payments are live. Disputed money isn't theirs.
      where: {
        courseId: c.id,
        recipientUserId: teacherId,
        status: { in: ["SUCCEEDED", "REFUNDED"] },
        ...donationMoneyFilter(isLiveMoney(await getPaymentSettings())),
      },
      _sum: { netCents: true, refundedCents: true },
      _count: { _all: true },
    }),
    getPaymentSettings(),
  ]);
  const active = enrolments.filter((e) => e.status === "ACTIVE").length;
  const held = sessions.filter((s) => s.startsAt.getTime() + s.durationMin * 60_000 < now);
  // A booked one-to-one class is for one learner: it's full when they came.
  const rates = held.map((s) => (s.enrollmentId ? Math.min(1, s._count.attendance) : active ? Math.min(1, s._count.attendance / active) : 0));
  // Credited to the teacher, less whatever was taken back by refunds since.
  const sum = (purpose: "COURSE_FEE" | "DONATION") =>
    money
      .filter((m) => m.purpose === purpose)
      .reduce((n, m) => ({ cents: n.cents + (m._sum?.netCents ?? 0) - (m._sum?.refundedCents ?? 0), count: n.count + (m.status === "SUCCEEDED" ? m._count._all : 0) }), { cents: 0, count: 0 });
  return {
    currency: settings.currency,
    students: {
      active,
      everEnrolled: enrolments.length,
      left: enrolments.filter((e) => e.status === "CANCELLED").length,
      removed: enrolments.filter((e) => e.status === "REMOVED").length,
      children: enrolments.filter((e) => e.status === "ACTIVE" && e.learnerKey !== "self").length,
      paid: enrolments.filter((e) => e.status === "ACTIVE" && !!e.paidDonationId).length,
    },
    classes: {
      total: sessions.length,
      held: held.length,
      /** Average share of active students who joined each held class, 0–100. */
      averageAttendance: rates.length ? Math.round((rates.reduce((a, b) => a + b, 0) / rates.length) * 100) : null,
      list: sessions.map((s) => ({
        id: s.id,
        title: s.title,
        startsAt: s.startsAt.toISOString(),
        held: s.startsAt.getTime() + s.durationMin * 60_000 < now,
        attended: s._count.attendance,
        messages: s._count.messages,
      })),
    },
    assignments: assignments.map((a) => {
      const max = a.kind === "QUIZ" ? (Array.isArray(a.questions) ? a.questions.length : 0) : a.maxPoints;
      const scored = a.submissions.filter((s) => s.score !== null);
      return {
        id: a.id,
        kind: a.kind,
        title: a.title,
        submitted: a.submissions.length,
        reviewed: a.submissions.filter((s) => s.status === "REVIEWED").length,
        averageScore: max && scored.length ? Math.round((scored.reduce((n, s) => n + (s.score ?? 0), 0) / scored.length / max) * 100) : null,
      };
    }),
    rating: ratingOf(course?.ratingCount ?? 0, course?.ratingSum ?? 0),
    /** Money received for this course, after refunds and before the payout fee. */
    earnings: {
      fees: sum("COURSE_FEE"),
      donations: sum("DONATION"),
      refunded: { cents: money.reduce((n, m) => n + (m._sum?.refundedCents ?? 0), 0), count: money.filter((m) => m.status === "REFUNDED").reduce((n, m) => n + m._count._all, 0) },
    },
  };
}
