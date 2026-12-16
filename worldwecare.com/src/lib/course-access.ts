/**
 * Who may do what on a course, shared by reviews, assignments, the class
 * chat and progress (docs/features/education.md, parts 7–12).
 *
 * A "learner" is one enrolment: the account holder themself ("self") or
 * one of their children (a StudentProfile). The account holder acts for
 * every learner on their account: a parent submits a child's work, asks
 * a child's question, and sees the child's progress. A child never has
 * an account (question 5.4).
 */

import { prisma } from "./db";
import { EducationError, teacherStatus } from "./teachers";
import { SELF } from "./families";

export type CourseRef = { id: string; slug: string; title: string; status: string; teacherId: string };

export async function findCourseRef(idOrSlug: string): Promise<CourseRef> {
  const c = await prisma.course.findFirst({
    where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    select: { id: true, slug: true, title: true, status: true, teacherId: true },
  });
  if (!c) throw new EducationError("That course isn't there any more.", 404);
  return c;
}

/** The course's teacher, on a course that wasn't taken down. */
export async function teacherCourse(idOrSlug: string, userId: string): Promise<CourseRef> {
  const c = await findCourseRef(idOrSlug);
  if (c.teacherId !== userId) throw new EducationError("Only the course's teacher can do that.", 403);
  if (c.status === "REMOVED") throw new EducationError("This course was taken down by the Education team.", 403);
  if (!(await teacherStatus(userId)).verified) {
    throw new EducationError("Your teaching is paused while your teacher verification isn't active. See Settings → Verification.", 403);
  }
  return c;
}

export interface LearnerRow {
  enrollmentId: string;
  /** "self" or the child's profile id. */
  key: string;
  /** The learner's own name: the member's, or the child's first name. */
  name: string;
  isChild: boolean;
}

/** The viewer's active learners in a course (themself and/or children). Empty when none. */
export async function myLearners(courseId: string, userId: string): Promise<LearnerRow[]> {
  const rows = await prisma.courseEnrollment.findMany({
    where: { courseId, studentId: userId, status: "ACTIVE" },
    orderBy: { enrolledAt: "asc" },
    select: { id: true, learnerKey: true, studentNameSnapshot: true, studentProfile: { select: { name: true } }, student: { select: { displayName: true } } },
  });
  return rows.map((r) => ({
    enrollmentId: r.id,
    key: r.learnerKey,
    name: r.studentProfile?.name ?? r.student?.displayName ?? r.studentNameSnapshot,
    isChild: r.learnerKey !== SELF,
  }));
}

/** Teacher, or an account with an active place on a live or archived course. */
export async function courseAccess(idOrSlug: string, userId: string): Promise<{ course: CourseRef; role: "teacher" | "learner"; learners: LearnerRow[] }> {
  const course = await findCourseRef(idOrSlug);
  if (course.teacherId === userId) {
    // A teacher whose verification is suspended or under question keeps no
    // access to the families on their courses (materials, roster, class chat).
    if (!(await teacherStatus(userId)).verified) {
      throw new EducationError("Your teaching is paused while your teacher verification isn't active. See Settings → Verification.", 403);
    }
    return { course, role: "teacher", learners: [] };
  }
  if (course.status === "PUBLISHED" || course.status === "ARCHIVED") {
    const learners = await myLearners(course.id, userId);
    if (learners.length) return { course, role: "learner", learners };
  }
  throw new EducationError("This is for the course's teacher and enrolled students.", 403);
}

/** One of the viewer's learners, chosen by key ("self" when there's no choice to make). */
export function pickLearner(learners: LearnerRow[], raw: unknown): LearnerRow {
  const key = typeof raw === "string" && raw ? raw : null;
  const found = key ? learners.find((l) => l.key === key) : learners.length === 1 ? learners[0] : learners.find((l) => l.key === SELF);
  if (!found) {
    throw new EducationError(key ? "That learner isn't enrolled in this course." : "Choose who this is for.", key ? 403 : 400);
  }
  return found;
}

/**
 * A broadcast that is a class (linked to a course session) is for the
 * course's teacher and enrolled students only: the watch page, its chat
 * and its recording all check this (PDF 4.4, "restricted access for
 * enrolled students only"). Linking already makes the broadcast unlisted,
 * so it is off the Live page; this also stops a forwarded link working
 * for someone who isn't enrolled.
 *
 * Returns null when the broadcast isn't a class (or the viewer may watch),
 * and the course to point them to when they may not.
 */
export async function classStreamRefusal(
  stream: { id: string; ownerUserId: string | null },
  userId: string,
): Promise<{ courseSlug: string; courseTitle: string } | null> {
  if (stream.ownerUserId === userId) return null;
  // Every course this broadcast is a class of: enrolled in any of them is enough
  // (a teacher may use one broadcast for two courses' joint class).
  const linked = await prisma.courseSession.findMany({
    where: { liveStreamId: stream.id },
    orderBy: { startsAt: "desc" },
    select: { course: { select: { id: true, slug: true, title: true } } },
    take: 20,
  });
  if (!linked.length) return null;
  const courses = [...new Map(linked.map((s) => [s.course.id, s.course])).values()];
  for (const c of courses) {
    try {
      const { role, learners: all } = await courseAccess(c.id, userId);
      if (role === "teacher") return null;
      // A booked one-to-one class on this broadcast: only that learner (or their parent) may watch.
      const latest = await prisma.courseSession.findFirst({
        where: { liveStreamId: stream.id, courseId: c.id, status: { not: "CANCELLED" } },
        orderBy: { startsAt: "desc" },
        select: { enrollmentId: true },
      });
      const learners = latest?.enrollmentId ? all.filter((l) => l.enrollmentId === latest.enrollmentId) : all;
      if (!learners.length) continue;
      // Removed by the teacher from the latest class on this broadcast (lib/classroom): not its broadcast either.
      const current = await prisma.courseSession.findFirst({
        where: { liveStreamId: stream.id, courseId: c.id, status: { not: "CANCELLED" }, startsAt: { lte: new Date(Date.now() + 15 * 60_000) } },
        orderBy: { startsAt: "desc" },
        select: { id: true },
      });
      if (current) {
        const out = await prisma.courseAttendance.count({
          where: { sessionId: current.id, enrollmentId: { in: learners.map((l) => l.enrollmentId) }, removedAt: { not: null } },
        });
        if (out >= learners.length) continue;
      }
      // A recorded class: only once one of their learners agreed to the recording on Join.
      const recorded = await prisma.courseSession.findFirst({
        where: { liveStreamId: stream.id, courseId: c.id, recorded: true, status: { not: "CANCELLED" } },
        select: { id: true },
      });
      if (recorded) {
        const agreed = await prisma.courseAttendance.count({
          where: { sessionId: recorded.id, enrollmentId: { in: learners.map((l) => l.enrollmentId) }, recordingConsentAt: { not: null } },
        });
        if (!agreed) continue;
      }
      return null;
    } catch {
      // try the next course
    }
  }
  return { courseSlug: courses[0].slug, courseTitle: courses[0].title };
}

/** The course (and class) a broadcast is linked to, or null when it isn't a class. */
export async function classOfStream(streamId: string): Promise<{ courseId: string; courseSlug: string; courseTitle: string; sessionId: string } | null> {
  const s = await prisma.courseSession.findFirst({
    where: { liveStreamId: streamId },
    orderBy: { startsAt: "desc" },
    select: { id: true, course: { select: { id: true, slug: true, title: true } } },
  });
  return s ? { courseId: s.course.id, courseSlug: s.course.slug, courseTitle: s.course.title, sessionId: s.id } : null;
}

export const CLASS_ONLY = "This broadcast is a class for the course's enrolled students.";
