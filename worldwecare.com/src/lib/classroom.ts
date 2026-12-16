/**
 * Education, part 9: the classroom page (docs/features/education.md).
 *
 * Every class has a page for the teacher and enrolled learners, with:
 *   • how to join (the broadcast or meeting link, part 4), and whether
 *     the class is recorded;
 *   • a class chat and a Q&A list. Learners post while the class is on
 *     (the join window: 15 minutes either side); the teacher can post
 *     any time. A parent speaks for an enrolled child, shown as
 *     "Mia (Sam's child)", so a teacher never talks to a child directly;
 *   • teacher controls: close or reopen the chat, hide a message, mark a
 *     question answered, and see who has joined.
 * The apps poll for new messages; there is no socket.
 *
 * Recording (question 5.6, with consent): the teacher marks a class as
 * recorded before it starts. Learners see a notice and agree when they
 * join, and the agreement is stored on their attendance. After the
 * class the teacher adds the recording (a file or a link) as material
 * for that class; only enrolled learners see it.
 *
 * The two-way video room (LiveKit) is still pending a server; this page
 * is where it will appear.
 */

import type { ClassMessageKind } from "@prisma/client";
import { prisma } from "./db";
import { containsBannedWord } from "./banned-words";
import { EducationError } from "./teachers";
import { courseAccess, pickLearner, type LearnerRow } from "./course-access";

export const CLASS_CHAT_LIMITS = { bodyMax: 1000, page: 200 } as const;
const EARLY_MS = 15 * 60_000;
const LATE_MS = 15 * 60_000;

type SessionRow = { id: string; title: string; description: string | null; startsAt: Date; durationMin: number; status: string; recorded: boolean; chatClosed: boolean; liveStreamId: string | null; meetingUrl: string | null };

function windowOf(s: { startsAt: Date; durationMin: number }) {
  const start = s.startsAt.getTime();
  return { opens: start - EARLY_MS, closes: start + s.durationMin * 60_000 + LATE_MS };
}

function isOn(s: { startsAt: Date; durationMin: number; status: string }, now = Date.now()): boolean {
  if (s.status === "CANCELLED") return false;
  const w = windowOf(s);
  return now >= w.opens && now <= w.closes;
}

async function sessionFor(idOrSlug: string, sessionId: string, userId: string) {
  const access = await courseAccess(idOrSlug, userId);
  const s = await prisma.courseSession.findFirst({
    where: { id: sessionId, courseId: access.course.id },
    select: { id: true, title: true, description: true, startsAt: true, durationMin: true, status: true, recorded: true, chatClosed: true, liveStreamId: true, meetingUrl: true },
  });
  if (!s) throw new EducationError("That class isn't there any more.", 404);
  return { ...access, s: s as SessionRow };
}

export async function getClassroom(idOrSlug: string, sessionId: string, userId: string) {
  const { course, role, learners, s } = await sessionFor(idOrSlug, sessionId, userId);
  const now = Date.now();
  const ends = s.startsAt.getTime() + s.durationMin * 60_000;
  const [stream, teacher, attendance, recordings, taught] = await Promise.all([
    s.liveStreamId ? prisma.liveStream.findUnique({ where: { id: s.liveStreamId }, select: { slug: true, title: true, status: true, recordingStoppedAt: true } }) : null,
    prisma.user.findUnique({ where: { id: course.teacherId }, select: { id: true, displayName: true, avatarUrl: true } }),
    role === "teacher"
      ? prisma.courseAttendance.findMany({
          where: { sessionId: s.id },
          orderBy: { joinedAt: "asc" },
          select: { joinedAt: true, recordingConsentAt: true, enrollment: { select: { id: true, studentNameSnapshot: true, studentProfile: { select: { name: true } }, student: { select: { displayName: true } } } } },
        })
      : prisma.courseAttendance.findMany({ where: { sessionId: s.id, enrollmentId: { in: learners.map((l) => l.enrollmentId) } }, select: { enrollmentId: true, recordingConsentAt: true } }),
    prisma.courseMaterial.findMany({ where: { sessionId: s.id, isRecording: true }, orderBy: { createdAt: "asc" }, select: { id: true, kind: true, title: true, url: true } }),
    role === "teacher" ? prisma.courseEnrollment.count({ where: { courseId: course.id, status: "ACTIVE" } }) : Promise.resolve(0),
  ]);
  const status = s.status === "SCHEDULED" && ends < now ? "COMPLETED" : s.status;
  // The lesson's broadcast, once over: its recording, as signed links (lib/live-streams).
  // Only a class marked recorded shows its broadcast's recording: the others' learners never agreed.
  const broadcastRecording =
    s.recorded && stream && stream.status === "ENDED" && stream.recordingStoppedAt
      ? await import("./live-streams").then((m) => m.listStreamRecordings(stream.slug, userId)).catch(() => null)
      : null;
  const joinedKeys = new Set(
    role === "learner" ? (attendance as Array<{ enrollmentId: string }>).map((a) => learners.find((l) => l.enrollmentId === a.enrollmentId)?.key) : [],
  );
  return {
    role,
    course: { id: course.id, slug: course.slug, title: course.title },
    teacher: teacher ? { id: teacher.id, name: teacher.displayName, avatarUrl: teacher.avatarUrl } : null,
    session: {
      id: s.id,
      title: s.title,
      description: s.description,
      startsAt: s.startsAt.toISOString(),
      endsAt: new Date(ends).toISOString(),
      durationMin: s.durationMin,
      status,
      recorded: s.recorded,
      chatClosed: s.chatClosed,
      /** The join window (and the learners' posting window) is open now. */
      isOn: isOn(s, now),
      opensAt: new Date(windowOf(s).opens).toISOString(),
      closesAt: new Date(windowOf(s).closes).toISOString(),
      liveStream: stream ? { slug: stream.slug, title: stream.title, status: stream.status } : null,
      // Learners join through Join (time window, attendance, recording consent); they see only the site.
      meetingUrl: role === "teacher" ? s.meetingUrl : s.meetingUrl ? (() => { try { return `${new URL(s.meetingUrl).origin}/`; } catch { return null; } })() : null,
    },
    /** The viewer's learners, each with whether they've joined (attendance) this class. */
    learners: learners.map((l) => ({ key: l.key, name: l.name, isChild: l.isChild, joined: joinedKeys.has(l.key) })),
    /** The recording(s), once the teacher has added one. Files open through the material link. */
    recordings: recordings.map((r) => ({ id: r.id, kind: r.kind, title: r.title, url: r.kind === "LINK" ? r.url : null })),
    /**
     * The recording of the class's broadcast, when it was recorded and has ended: segments with
     * signed links (good for 6 hours), or `available: false` with the reason. Null when there is none.
     */
    broadcastRecording: broadcastRecording
      ? { available: broadcastRecording.available, reason: broadcastRecording.reason, segments: broadcastRecording.recordings }
      : null,
    /** Teacher only: who joined, and whether they agreed to the recording. */
    attendance:
      role === "teacher"
        ? {
            enrolled: taught,
            joined: (attendance as Array<{ joinedAt: Date; recordingConsentAt: Date | null; enrollment: { id: string; studentNameSnapshot: string; studentProfile: { name: string } | null; student: { displayName: string } } }>).map((a) => ({
              enrollmentId: a.enrollment.id,
              name: a.enrollment.studentProfile ? `${a.enrollment.studentProfile.name} (${a.enrollment.student.displayName}'s child)` : (a.enrollment.student?.displayName ?? a.enrollment.studentNameSnapshot),
              joinedAt: a.joinedAt.toISOString(),
              recordingConsent: !!a.recordingConsentAt,
            })),
          }
        : null,
    canPost: !s.chatClosed && s.status !== "CANCELLED" && (role === "teacher" || isOn(s, now)),
  };
}

export interface ClassMessageDto {
  id: string;
  kind: ClassMessageKind;
  body: string;
  authorName: string;
  isTeacher: boolean;
  mine: boolean;
  answered: boolean;
  /** Teacher view only: hidden messages are listed, marked. */
  hidden: boolean;
  createdAt: string;
}

export async function listClassMessages(idOrSlug: string, sessionId: string, userId: string, after?: string | null) {
  const { role, s } = await sessionFor(idOrSlug, sessionId, userId);
  const since = after ? new Date(after) : null;
  const rows = await prisma.classMessage.findMany({
    where: {
      sessionId: s.id,
      ...(role === "teacher" ? {} : { hiddenAt: null }),
      ...(since && !Number.isNaN(since.getTime()) ? { createdAt: { gt: since } } : {}),
    },
    // The latest page (a busy class can pass it), shown oldest first.
    orderBy: { createdAt: "desc" },
    take: CLASS_CHAT_LIMITS.page,
    select: { id: true, kind: true, body: true, authorName: true, authorId: true, isTeacher: true, answeredAt: true, hiddenAt: true, createdAt: true },
  });
  rows.reverse();
  // Answered and hidden change after a message was sent, so the client refreshes whole questions it already has.
  return {
    chatClosed: s.chatClosed,
    items: rows.map(
      (r): ClassMessageDto => ({
        id: r.id,
        kind: r.kind,
        body: r.body,
        authorName: r.authorName,
        isTeacher: r.isTeacher,
        mine: r.authorId === userId,
        answered: !!r.answeredAt,
        hidden: !!r.hiddenAt,
        createdAt: r.createdAt.toISOString(),
      }),
    ),
  };
}

export async function postClassMessage(
  idOrSlug: string,
  sessionId: string,
  user: { id: string; displayName: string },
  input: { body?: unknown; kind?: unknown; learner?: unknown },
) {
  const { role, learners, s } = await sessionFor(idOrSlug, sessionId, user.id);
  if (s.status === "CANCELLED") throw new EducationError("This class was cancelled.");
  if (s.chatClosed) throw new EducationError("The teacher has closed the chat for this class.", 403);
  if (role === "learner" && !isOn(s)) throw new EducationError("The class chat opens 15 minutes before the class and closes 15 minutes after it.", 403);
  const body = typeof input.body === "string" ? input.body.trim() : "";
  if (!body) throw new EducationError("Write a message.");
  if (body.length > CLASS_CHAT_LIMITS.bodyMax) throw new EducationError(`Keep it under ${CLASS_CHAT_LIMITS.bodyMax} characters.`);
  if (await containsBannedWord(body)) throw new EducationError("Please reword your message.");
  let authorName = user.displayName;
  if (role === "learner") {
    const l: LearnerRow = pickLearner(learners, input.learner);
    // A child never posts: their parent does, named as such.
    authorName = l.isChild ? `${l.name} (${user.displayName}'s child)` : user.displayName;
  }
  const kind: ClassMessageKind = input.kind === "QUESTION" && role === "learner" ? "QUESTION" : "CHAT";
  await prisma.classMessage.create({
    data: { sessionId: s.id, authorId: user.id, authorName: authorName.slice(0, 160), isTeacher: role === "teacher", kind, body },
  });
  return listClassMessages(idOrSlug, sessionId, user.id);
}

/** Teacher controls: close/reopen the chat, hide/show a message, mark a question answered. */
export async function moderateClass(
  idOrSlug: string,
  sessionId: string,
  userId: string,
  input: { action?: unknown; messageId?: unknown },
) {
  const { role, s } = await sessionFor(idOrSlug, sessionId, userId);
  if (role !== "teacher") throw new EducationError("Only the teacher can do that.", 403);
  const action = String(input.action ?? "");
  if (action === "close" || action === "open") {
    await prisma.courseSession.update({ where: { id: s.id }, data: { chatClosed: action === "close" } });
    return listClassMessages(idOrSlug, sessionId, userId);
  }
  const id = typeof input.messageId === "string" ? input.messageId : "";
  const m = await prisma.classMessage.findFirst({ where: { id, sessionId: s.id }, select: { id: true, kind: true } });
  if (!m) throw new EducationError("That message isn't there any more.", 404);
  if (action === "hide" || action === "show") {
    await prisma.classMessage.update({ where: { id: m.id }, data: { hiddenAt: action === "hide" ? new Date() : null } });
  } else if (action === "answered" || action === "unanswered") {
    if (m.kind !== "QUESTION") throw new EducationError("Only questions can be marked answered.");
    await prisma.classMessage.update({ where: { id: m.id }, data: { answeredAt: action === "answered" ? new Date() : null } });
  } else {
    throw new EducationError("Unknown action.");
  }
  return listClassMessages(idOrSlug, sessionId, userId);
}
