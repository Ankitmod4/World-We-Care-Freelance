/**
 * A parent's consents, per child enrolment (docs/features/education.md):
 *
 *  • the consent to the child joining the course, given on Enrol
 *    (CourseEnrollment.parentConsentAt). "Withdraw consent" takes the
 *    child off the course through the ordinary leave flow
 *    (courses.ts leaveCourse): the place ends, nothing else is deleted,
 *    and the parent can enrol them again later (giving consent again).
 *  • the consents to recorded classes, given on "Join class"
 *    (CourseAttendance.recordingConsentAt). Joining a recorded class
 *    always asks again (courses.ts joinSession), and watching a recorded
 *    class's broadcast needs a consent on record (course-access.ts
 *    classStreamRefusal). "Stop agreeing to recordings" clears the
 *    consent on the child's classes that haven't ended yet, so they are
 *    asked again before taking part; recordings of classes already over
 *    were made with consent and stay as they are.
 */

import { prisma } from "./db";
import { EducationError } from "./teachers";
import { leaveCourse } from "./courses";
import { createUserNotification } from "./notifications";

export interface RecordingConsentDto {
  sessionId: string;
  title: string;
  startsAt: string;
  agreedAt: string;
  /** The class is over: the consent covered a recording that was made. */
  ended: boolean;
}

export interface ChildConsentDto {
  enrollmentId: string;
  child: { id: string; name: string };
  course: { id: string; slug: string; title: string };
  /** When the parent agreed to the child joining (null on very old places). */
  consentAt: string | null;
  enrolledAt: string;
  recordings: RecordingConsentDto[];
  /** Recorded classes still to come: the parent will be asked on Join. */
  upcomingRecorded: number;
}

/** Every child place the parent holds now, with its consents. */
export async function familyConsents(parentId: string): Promise<ChildConsentDto[]> {
  const rows = await prisma.courseEnrollment.findMany({
    where: { studentId: parentId, status: "ACTIVE", studentProfileId: { not: null } },
    orderBy: { enrolledAt: "desc" },
    take: 200,
    select: {
      id: true,
      courseId: true,
      parentConsentAt: true,
      enrolledAt: true,
      studentProfile: { select: { id: true, name: true } },
      course: { select: { slug: true, title: true } },
      attendance: {
        where: { recordingConsentAt: { not: null } },
        orderBy: { joinedAt: "desc" },
        take: 50,
        select: { recordingConsentAt: true, session: { select: { id: true, title: true, startsAt: true, durationMin: true } } },
      },
    },
  });
  const now = Date.now();
  const upcoming = rows.length
    ? await prisma.courseSession.findMany({
        where: { courseId: { in: [...new Set(rows.map((r) => r.courseId))] }, recorded: true, status: "SCHEDULED", startsAt: { gt: new Date(now) } },
        select: { courseId: true, enrollmentId: true },
      })
    : [];
  return rows.map((r) => ({
    enrollmentId: r.id,
    child: { id: r.studentProfile!.id, name: r.studentProfile!.name },
    course: { id: r.courseId, slug: r.course.slug, title: r.course.title },
    consentAt: r.parentConsentAt?.toISOString() ?? null,
    enrolledAt: r.enrolledAt.toISOString(),
    recordings: r.attendance.map((a) => ({
      sessionId: a.session.id,
      title: a.session.title,
      startsAt: a.session.startsAt.toISOString(),
      agreedAt: a.recordingConsentAt!.toISOString(),
      ended: a.session.startsAt.getTime() + a.session.durationMin * 60_000 < now,
    })),
    upcomingRecorded: upcoming.filter((s) => s.courseId === r.courseId && (!s.enrollmentId || s.enrollmentId === r.id)).length,
  }));
}

async function ownChildPlace(parentId: string, enrollmentId: string) {
  const e = await prisma.courseEnrollment.findUnique({
    where: { id: enrollmentId },
    select: { id: true, studentId: true, status: true, learnerKey: true, courseId: true, studentProfileId: true, studentNameSnapshot: true, course: { select: { title: true, teacherId: true } } },
  });
  if (!e || e.studentId !== parentId || !e.studentProfileId) throw new EducationError("That place isn't there any more.", 404);
  return e;
}

/**
 * Withdraw the parent's consent: the child leaves the course (the same
 * as "Take out"), and the teacher is told the parent withdrew consent.
 */
export async function withdrawChildConsent(parentId: string, enrollmentId: string): Promise<ChildConsentDto[]> {
  const e = await ownChildPlace(parentId, enrollmentId);
  if (e.status === "ACTIVE") {
    await leaveCourse(e.courseId, parentId, e.learnerKey);
    await createUserNotification({
      userId: e.course.teacherId,
      type: "COURSE_UPDATE",
      title: `${e.studentNameSnapshot} left "${e.course.title.slice(0, 60)}"`,
      body: "Their parent withdrew consent.",
      actionUrl: `/education/teach/${e.courseId}`,
    }).catch(() => undefined);
  }
  return familyConsents(parentId);
}

/**
 * Stop agreeing to recordings: clear the child's recording consent on
 * classes that haven't ended, so they're asked again. Returns how many
 * consents were cleared, and the consents as they now stand.
 */
export async function stopRecordingConsent(parentId: string, enrollmentId: string): Promise<{ cleared: number; consents: ChildConsentDto[] }> {
  const e = await ownChildPlace(parentId, enrollmentId);
  const now = Date.now();
  const rows = await prisma.courseAttendance.findMany({
    where: { enrollmentId: e.id, recordingConsentAt: { not: null } },
    select: { id: true, session: { select: { startsAt: true, durationMin: true } } },
  });
  const open = rows.filter((r) => r.session.startsAt.getTime() + r.session.durationMin * 60_000 >= now).map((r) => r.id);
  const cleared = open.length
    ? (await prisma.courseAttendance.updateMany({ where: { id: { in: open } }, data: { recordingConsentAt: null } })).count
    : 0;
  return { cleared, consents: await familyConsents(parentId) };
}
