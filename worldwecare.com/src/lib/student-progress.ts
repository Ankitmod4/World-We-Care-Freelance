/**
 * Per-student progress for a course's teacher (part 10): one row per
 * learner with an active place, counted, never stored.
 *
 *  • attendance: held classes the learner COULD attend that they joined.
 *    A booked one-to-one class (CourseSession.enrollmentId) counts only
 *    for the learner it was booked for; cancelled classes never count.
 *  • work: assignments and quizzes set, how many the learner handed in,
 *    how many were marked, and the average mark (as a percentage, over
 *    marked work that has points).
 *  • lessons: self-paced lessons the learner has marked done, out of the
 *    course's lessons.
 *  • last attended: when they last pressed "Join class".
 *  • plan: the learner's learning plan, only when they (or, for a child,
 *    the parent) chose to let their teachers see it.
 */

import { prisma } from "./db";
import { teacherCourse } from "./course-access";
import { sharedPlansFor, type SharedPlan } from "./learning-plans";

export interface StudentProgressRow {
  enrollmentId: string;
  /** The account to contact: the student, or a child's parent. */
  studentId: string;
  name: string;
  avatarUrl: string | null;
  /** Set for a child: the parent, the only person the teacher deals with. */
  parent: { id: string; name: string } | null;
  childAge: number | null;
  enrolledAt: string;
  attendance: {
    /** Held classes this learner could attend. */
    held: number;
    attended: number;
    /** attended / held, 0–100, or null before any class was held. */
    rate: number | null;
    lastAttendedAt: string | null;
  };
  work: {
    set: number;
    submitted: number;
    graded: number;
    /** 0–100, or null when nothing with points has been marked. */
    averageGrade: number | null;
  };
  lessons: { total: number; done: number };
  /** Their shared learning plan, or null (not shared, or empty). */
  plan: SharedPlan | null;
}

export async function courseStudentProgress(idOrSlug: string, teacherId: string): Promise<{ course: { id: string; slug: string; title: string }; students: StudentProgressRow[] }> {
  const c = await teacherCourse(idOrSlug, teacherId);
  const enrollments = await prisma.courseEnrollment.findMany({
    where: { courseId: c.id, status: "ACTIVE" },
    orderBy: { enrolledAt: "asc" },
    take: 2000,
    select: {
      id: true,
      studentId: true,
      studentProfileId: true,
      studentNameSnapshot: true,
      enrolledAt: true,
      studentProfile: { select: { name: true, birthYear: true } },
      student: { select: { displayName: true, avatarUrl: true } },
    },
  });
  const ids = enrollments.map((e) => e.id);
  const now = Date.now();
  const [sessions, attendance, assignments, submissions, lessonCount, completions, plans] = await Promise.all([
    prisma.courseSession.findMany({
      where: { courseId: c.id, status: { not: "CANCELLED" } },
      select: { id: true, startsAt: true, durationMin: true, enrollmentId: true },
    }),
    ids.length
      ? prisma.courseAttendance.findMany({
          where: { enrollmentId: { in: ids }, session: { courseId: c.id, status: { not: "CANCELLED" } } },
          select: { enrollmentId: true, sessionId: true, joinedAt: true },
        })
      : [],
    prisma.courseAssignment.findMany({ where: { courseId: c.id }, select: { id: true, kind: true, maxPoints: true, questions: true } }),
    ids.length
      ? prisma.assignmentSubmission.findMany({
          where: { enrollmentId: { in: ids }, assignment: { courseId: c.id } },
          select: { enrollmentId: true, assignmentId: true, status: true, score: true },
        })
      : [],
    prisma.courseLesson.count({ where: { courseId: c.id } }),
    ids.length
      ? prisma.lessonCompletion.groupBy({ by: ["enrollmentId"], where: { enrollmentId: { in: ids }, lesson: { courseId: c.id } }, _count: { _all: true } })
      : [],
    sharedPlansFor(enrollments),
  ]);

  const ended = (s: { startsAt: Date; durationMin: number }) => s.startsAt.getTime() + s.durationMin * 60_000 < now;
  const maxOf = new Map(assignments.map((a) => [a.id, a.kind === "QUIZ" ? (Array.isArray(a.questions) ? a.questions.length : 0) : (a.maxPoints ?? 0)]));
  const doneBy = new Map(completions.map((g) => [g.enrollmentId, g._count._all]));
  const year = new Date().getUTCFullYear();

  const students = enrollments.map((e): StudentProgressRow => {
    // Classes this learner could attend: group classes, and one-to-ones booked for them.
    const theirs = sessions.filter((s) => !s.enrollmentId || s.enrollmentId === e.id);
    const held = new Set(theirs.filter(ended).map((s) => s.id));
    const mine = attendance.filter((a) => a.enrollmentId === e.id);
    const attended = mine.filter((a) => held.has(a.sessionId)).length;
    const last = mine.reduce<Date | null>((m, a) => (!m || a.joinedAt > m ? a.joinedAt : m), null);
    const subs = submissions.filter((s) => s.enrollmentId === e.id);
    const scored = subs.filter((s) => s.score !== null && (maxOf.get(s.assignmentId) ?? 0) > 0);
    const child = e.studentProfile;
    return {
      enrollmentId: e.id,
      studentId: e.studentId,
      name: child?.name ?? e.student?.displayName ?? e.studentNameSnapshot,
      avatarUrl: child ? null : (e.student?.avatarUrl ?? null),
      parent: child ? { id: e.studentId, name: e.student?.displayName ?? "Parent" } : null,
      childAge: child ? year - child.birthYear : null,
      enrolledAt: e.enrolledAt.toISOString(),
      attendance: {
        held: held.size,
        attended,
        rate: held.size ? Math.round((attended / held.size) * 100) : null,
        lastAttendedAt: last?.toISOString() ?? null,
      },
      work: {
        set: assignments.length,
        submitted: subs.length,
        graded: subs.filter((s) => s.status === "REVIEWED").length,
        averageGrade: scored.length
          ? Math.round((scored.reduce((n, s) => n + Math.min(1, (s.score ?? 0) / (maxOf.get(s.assignmentId) as number)), 0) / scored.length) * 100)
          : null,
      },
      lessons: { total: lessonCount, done: Math.min(lessonCount, doneBy.get(e.id) ?? 0) },
      plan: plans.get(e.id) ?? null,
    };
  });
  return { course: { id: c.id, slug: c.slug, title: c.title }, students };
}
