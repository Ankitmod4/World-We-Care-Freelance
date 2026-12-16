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
 * The live classroom (presence and the teacher's controls): the class
 * page sends a heartbeat every 20 seconds while it's open, which stamps
 * lastSeenAt on the viewer's attendance (the row Join creates); "in class
 * now" is seen in the last minute. Learners raise and lower a hand; the
 * teacher sees who is in class (raised hands first) and who left, lowers
 * a hand, mutes a learner in this class's chat, or removes a learner from
 * this class with an optional reason (they can't rejoin or post, their
 * class page closes on its next heartbeat, and the account is told), and
 * can let them back in. The Education team sees each class's attendance
 * and chat (read-only, with hide/show) from the admin course page.
 *
 * The two-way video room (LiveKit) is still pending a server; this page
 * is where it will appear.
 */

import type { ClassMessageKind } from "@prisma/client";
import { prisma } from "./db";
import { containsBannedWord } from "./banned-words";
import { EducationError } from "./teachers";
import { courseAccess, pickLearner, type LearnerRow } from "./course-access";
import { createUserNotification } from "./notifications";

export const CLASS_CHAT_LIMITS = { bodyMax: 1000, page: 200 } as const;
const EARLY_MS = 15 * 60_000;
const LATE_MS = 15 * 60_000;

type SessionRow = { id: string; title: string; description: string | null; startsAt: Date; durationMin: number; status: string; recorded: boolean; chatClosed: boolean; liveStreamId: string | null; meetingUrl: string | null; enrollmentId?: string | null };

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
    select: { id: true, title: true, description: true, startsAt: true, durationMin: true, status: true, recorded: true, chatClosed: true, liveStreamId: true, meetingUrl: true, enrollmentId: true },
  });
  if (!s) throw new EducationError("That class isn't there any more.", 404);
  // A booked one-to-one class (lib/course-booking): only its own learner (or their parent) and the teacher.
  const learners = s.enrollmentId && access.role === "learner" ? access.learners.filter((l) => l.enrollmentId === s.enrollmentId) : access.learners;
  if (access.role === "learner" && !learners.length) throw new EducationError("That class isn't there any more.", 404);
  return { ...access, learners, s: s as SessionRow };
}

export async function getClassroom(idOrSlug: string, sessionId: string, userId: string) {
  const ctx = await sessionFor(idOrSlug, sessionId, userId);
  const { course, role, learners, s } = ctx;
  const now = Date.now();
  const ends = s.startsAt.getTime() + s.durationMin * 60_000;
  const [stream, teacher, attendance, recordings, taught, presence] = await Promise.all([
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
    // A booked one-to-one class has one learner, not the whole course.
    role === "teacher" ? (s.enrollmentId ? Promise.resolve(1) : prisma.courseEnrollment.count({ where: { courseId: course.id, status: "ACTIVE" } })) : Promise.resolve(0),
    presenceFor(ctx),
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
    /** Who is in class now, raised hands, and (learners) whether the teacher muted or removed them. */
    presence,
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
  const { role, learners, s } = await sessionFor(idOrSlug, sessionId, userId);
  if (role === "learner") await refuseIfRemovedFromClass(s.id, learners);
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
    // The teacher's controls (live classroom): a removed or muted learner can't post in this class.
    const att = await prisma.courseAttendance.findUnique({
      where: { sessionId_enrollmentId: { sessionId: s.id, enrollmentId: l.enrollmentId } },
      select: { mutedAt: true, removedAt: true },
    });
    if (att?.removedAt) throw new EducationError(removedMessage(l), 403, "REMOVED_FROM_CLASS");
    if (att?.mutedAt) {
      throw new EducationError(
        l.isChild ? `The teacher has muted ${l.name} in this class's chat.` : "The teacher has muted you in this class's chat.",
        403,
        "MUTED_IN_CLASS",
      );
    }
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

/* ── the live classroom: presence, hands, the teacher's controls ── */

export const CLASS_PRESENCE = {
  /** How often an open class page says it's still there. */
  heartbeatSec: 20,
  /** "In class now": seen within this long. */
  presentSec: 60,
  /** The removal reason, at most. */
  reasonMax: 300,
} as const;

type ClassCtx = Awaited<ReturnType<typeof sessionFor>>;

const ATT_SELECT = {
  enrollmentId: true,
  joinedAt: true,
  lastSeenAt: true,
  handRaisedAt: true,
  mutedAt: true,
  removedAt: true,
  removedReason: true,
  recordingConsentAt: true,
  enrollment: {
    select: {
      studentId: true,
      learnerKey: true,
      studentNameSnapshot: true,
      studentProfile: { select: { name: true } },
      student: { select: { displayName: true } },
    },
  },
} as const;

type AttRow = {
  enrollmentId: string;
  joinedAt: Date;
  lastSeenAt: Date | null;
  handRaisedAt: Date | null;
  mutedAt: Date | null;
  removedAt: Date | null;
  removedReason: string | null;
  recordingConsentAt: Date | null;
  enrollment: {
    studentId: string;
    learnerKey: string;
    studentNameSnapshot: string;
    studentProfile: { name: string } | null;
    student: { displayName: string } | null;
  };
};

/** Seen in the last minute (and not removed). */
function inClassNow(a: { lastSeenAt: Date | null; removedAt: Date | null }, now: number): boolean {
  return !a.removedAt && !!a.lastSeenAt && now - a.lastSeenAt.getTime() <= CLASS_PRESENCE.presentSec * 1000;
}

/** One learner who joined the class, as the teacher (and the Education team) sees them. */
export interface ClassParticipantDto {
  enrollmentId: string;
  /** The learner's own name: the member's, or the child's. */
  name: string;
  isChild: boolean;
  /** A child: the parent who enrolled them. */
  parentName: string | null;
  joinedAt: string;
  lastSeenAt: string | null;
  /** Seen in the last minute. */
  inClass: boolean;
  /** Raised while in class; null otherwise. */
  handRaisedAt: string | null;
  muted: boolean;
  removed: boolean;
  removedAt: string | null;
  removedReason: string | null;
  recordingConsent: boolean;
}

/** One of the viewer's own learners in this class. */
export interface ClassMineDto {
  key: string;
  name: string;
  isChild: boolean;
  /** Pressed Join for this class. */
  joined: boolean;
  inClass: boolean;
  handRaised: boolean;
  muted: boolean;
  removed: boolean;
  removedReason: string | null;
}

export interface ClassPresenceDto {
  role: "teacher" | "learner";
  /** The join window is open. */
  isOn: boolean;
  /** Learners in class now. */
  inClass: number;
  /** Raised hands of learners in class now. */
  handsRaised: number;
  heartbeatSec: number;
  /** Learners: each of the viewer's learners. Empty for the teacher. */
  mine: ClassMineDto[];
  /** Learners: the teacher removed every one of the viewer's learners from this class, so the page closes. */
  removed: boolean;
  /** Teacher: everyone who joined, raised hands first, then in class, then those who left, then removed. */
  participants: ClassParticipantDto[] | null;
}

function participantOf(a: AttRow, now: number): ClassParticipantDto {
  const child = a.enrollment.studentProfile;
  const here = inClassNow(a, now);
  return {
    enrollmentId: a.enrollmentId,
    name: child?.name ?? a.enrollment.student?.displayName ?? a.enrollment.studentNameSnapshot,
    isChild: !!child,
    parentName: child ? (a.enrollment.student?.displayName ?? null) : null,
    joinedAt: a.joinedAt.toISOString(),
    lastSeenAt: a.lastSeenAt?.toISOString() ?? null,
    inClass: here,
    handRaisedAt: here && a.handRaisedAt ? a.handRaisedAt.toISOString() : null,
    muted: !!a.mutedAt,
    removed: !!a.removedAt,
    removedAt: a.removedAt?.toISOString() ?? null,
    removedReason: a.removedAt ? a.removedReason : null,
    recordingConsent: !!a.recordingConsentAt,
  };
}

/** Raised hands (oldest first), then in class (by name), then left (latest first), then removed. */
function sortParticipants(list: ClassParticipantDto[]): ClassParticipantDto[] {
  const rank = (p: ClassParticipantDto) => (p.removed ? 3 : p.handRaisedAt ? 0 : p.inClass ? 1 : 2);
  return list.sort((a, b) => {
    const r = rank(a) - rank(b);
    if (r) return r;
    if (a.handRaisedAt && b.handRaisedAt) return a.handRaisedAt.localeCompare(b.handRaisedAt);
    if (rank(a) === 2) return (b.lastSeenAt ?? b.joinedAt).localeCompare(a.lastSeenAt ?? a.joinedAt);
    return a.name.localeCompare(b.name);
  });
}

async function attendanceRows(sessionId: string): Promise<AttRow[]> {
  return (await prisma.courseAttendance.findMany({ where: { sessionId }, orderBy: { joinedAt: "asc" }, select: ATT_SELECT })) as AttRow[];
}

async function presenceFor(ctx: Pick<ClassCtx, "role" | "learners" | "s">): Promise<ClassPresenceDto> {
  const { role, learners, s } = ctx;
  const now = Date.now();
  const rows = await attendanceRows(s.id);
  const all = rows.map((r) => participantOf(r, now));
  const base = {
    role,
    isOn: isOn(s, now),
    inClass: all.filter((p) => p.inClass).length,
    handsRaised: all.filter((p) => p.handRaisedAt).length,
    heartbeatSec: CLASS_PRESENCE.heartbeatSec,
  };
  if (role === "teacher") return { ...base, mine: [], removed: false, participants: sortParticipants(all) };
  const mine = learners.map((l): ClassMineDto => {
    const p = all.find((x) => x.enrollmentId === l.enrollmentId);
    return {
      key: l.key,
      name: l.name,
      isChild: l.isChild,
      joined: !!p,
      inClass: !!p?.inClass,
      handRaised: !!p?.handRaisedAt,
      muted: !!p?.muted,
      removed: !!p?.removed,
      removedReason: p?.removedReason ?? null,
    };
  });
  return { ...base, mine, removed: mine.length > 0 && mine.every((m) => m.removed), participants: null };
}

function removedMessage(l: { name: string; isChild: boolean }, reason?: string | null): string {
  const who = l.isChild ? `The teacher removed ${l.name} from this class` : "The teacher removed you from this class";
  return `${who}, so ${l.isChild ? "they" : "you"} can't rejoin it.${reason ? ` Reason: ${reason}` : ""}`;
}

/** A learner whose every learner was removed from the class can't read its chat. */
async function refuseIfRemovedFromClass(sessionId: string, learners: LearnerRow[]): Promise<void> {
  if (!learners.length) return;
  const removed = await prisma.courseAttendance.findMany({
    where: { sessionId, enrollmentId: { in: learners.map((l) => l.enrollmentId) }, removedAt: { not: null } },
    select: { enrollmentId: true, removedReason: true },
  });
  if (removed.length < learners.length) return;
  const l = learners[0];
  throw new EducationError(
    learners.length === 1 ? removedMessage(l, removed[0].removedReason) : "The teacher removed your family from this class, so you can't rejoin it.",
    403,
    "REMOVED_FROM_CLASS",
  );
}

/**
 * Join refuses a learner the teacher removed from this class (lib/courses joinSession).
 * Throws 403 REMOVED_FROM_CLASS with the reason when there is one.
 */
export async function refuseRemovedJoin(sessionId: string, enrollmentId: string): Promise<void> {
  const a = await prisma.courseAttendance.findUnique({
    where: { sessionId_enrollmentId: { sessionId, enrollmentId } },
    select: { removedAt: true, removedReason: true, enrollment: { select: { learnerKey: true, studentProfile: { select: { name: true } } } } },
  });
  if (!a?.removedAt) return;
  const child = a.enrollment.studentProfile;
  throw new EducationError(removedMessage({ name: child?.name ?? "", isChild: !!child }, a.removedReason), 403, "REMOVED_FROM_CLASS");
}

/**
 * POST …/presence: the class page's heartbeat, every 20 seconds while open. Stamps lastSeenAt on the
 * viewer's joined, not-removed learners while the class is on; answers with who is in class.
 */
export async function classHeartbeat(idOrSlug: string, sessionId: string, userId: string): Promise<ClassPresenceDto> {
  const ctx = await sessionFor(idOrSlug, sessionId, userId);
  if (ctx.role === "learner" && isOn(ctx.s) && ctx.learners.length) {
    await prisma.courseAttendance.updateMany({
      where: { sessionId: ctx.s.id, enrollmentId: { in: ctx.learners.map((l) => l.enrollmentId) }, removedAt: null },
      data: { lastSeenAt: new Date() },
    });
  }
  return presenceFor(ctx);
}

/** POST …/hand { raised, learner? }: a learner who joined raises or lowers their hand while the class is on. */
export async function setHand(idOrSlug: string, sessionId: string, userId: string, input: { raised?: unknown; learner?: unknown }): Promise<ClassPresenceDto> {
  const ctx = await sessionFor(idOrSlug, sessionId, userId);
  if (ctx.role !== "learner") throw new EducationError("Only students raise a hand.", 403);
  const l = pickLearner(ctx.learners, input.learner);
  const raised = input.raised !== false;
  const a = await prisma.courseAttendance.findUnique({
    where: { sessionId_enrollmentId: { sessionId: ctx.s.id, enrollmentId: l.enrollmentId } },
    select: { id: true, removedAt: true, removedReason: true },
  });
  if (a?.removedAt) throw new EducationError(removedMessage(l, a.removedReason), 403, "REMOVED_FROM_CLASS");
  if (raised) {
    if (!a) throw new EducationError(l.isChild ? `Join the class for ${l.name} first.` : "Join the class first.", 409, "NOT_JOINED");
    if (ctx.s.status === "CANCELLED" || !isOn(ctx.s)) throw new EducationError("You can raise your hand while the class is on.", 403);
  }
  if (a) {
    await prisma.courseAttendance.update({
      where: { id: a.id },
      data: raised ? { handRaisedAt: new Date(), lastSeenAt: new Date() } : { handRaisedAt: null },
    });
  }
  return presenceFor(ctx);
}

export type ParticipantAction = "lower" | "mute" | "unmute" | "remove" | "readmit";
const PARTICIPANT_ACTIONS: readonly ParticipantAction[] = ["lower", "mute", "unmute", "remove", "readmit"];

/**
 * POST …/participants { action, enrollmentId, reason? } (the teacher): lower a raised hand, mute or unmute
 * a learner in this class's chat, remove a learner from this class (optional reason; they can't rejoin or
 * post, and the account is told) or let them back in.
 */
export async function manageParticipant(
  idOrSlug: string,
  sessionId: string,
  userId: string,
  input: { action?: unknown; enrollmentId?: unknown; reason?: unknown },
): Promise<ClassPresenceDto> {
  const ctx = await sessionFor(idOrSlug, sessionId, userId);
  if (ctx.role !== "teacher") throw new EducationError("Only the teacher can do that.", 403);
  const action = String(input.action ?? "") as ParticipantAction;
  if (!PARTICIPANT_ACTIONS.includes(action)) throw new EducationError("Unknown action.");
  const enrollmentId = typeof input.enrollmentId === "string" ? input.enrollmentId : "";
  const a = await prisma.courseAttendance.findUnique({
    where: { sessionId_enrollmentId: { sessionId: ctx.s.id, enrollmentId } },
    select: ATT_SELECT,
  });
  if (!a) throw new EducationError("That student hasn't joined this class.", 404);
  const row = a as AttRow;
  const now = new Date();
  if (action === "lower") {
    await prisma.courseAttendance.update({ where: { sessionId_enrollmentId: { sessionId: ctx.s.id, enrollmentId } }, data: { handRaisedAt: null } });
  } else if (action === "mute" || action === "unmute") {
    await prisma.courseAttendance.update({
      where: { sessionId_enrollmentId: { sessionId: ctx.s.id, enrollmentId } },
      data: { mutedAt: action === "mute" ? (row.mutedAt ?? now) : null },
    });
  } else {
    const child = row.enrollment.studentProfile;
    const name = child?.name ?? row.enrollment.student?.displayName ?? row.enrollment.studentNameSnapshot;
    const where = `“${ctx.s.title}” (${ctx.course.title})`;
    const url = `/education/courses/${ctx.course.slug}`;
    if (action === "remove") {
      if (row.removedAt) return presenceFor(ctx);
      const raw = typeof input.reason === "string" ? input.reason.trim().replace(/\s+/g, " ") : "";
      if (raw.length > CLASS_PRESENCE.reasonMax) throw new EducationError(`Keep the reason under ${CLASS_PRESENCE.reasonMax} characters.`);
      if (raw && (await containsBannedWord(raw))) throw new EducationError("Please reword the reason.");
      const reason = raw || null;
      await prisma.courseAttendance.update({
        where: { sessionId_enrollmentId: { sessionId: ctx.s.id, enrollmentId } },
        data: { removedAt: now, removedReason: reason, handRaisedAt: null },
      });
      await createUserNotification({
        userId: row.enrollment.studentId,
        type: "COURSE_UPDATE",
        title: child ? `${name} was removed from a class` : "You were removed from a class",
        body: `${child ? `The teacher removed ${name} from the class` : "The teacher removed you from the class"} ${where}, so ${child ? "they" : "you"} can't rejoin it.${reason ? ` Reason: ${reason}` : ""} You're still enrolled in the course.`,
        actionUrl: url,
      });
    } else {
      if (!row.removedAt) return presenceFor(ctx);
      await prisma.courseAttendance.update({
        where: { sessionId_enrollmentId: { sessionId: ctx.s.id, enrollmentId } },
        data: { removedAt: null, removedReason: null, lastSeenAt: null },
      });
      await createUserNotification({
        userId: row.enrollment.studentId,
        type: "COURSE_UPDATE",
        title: child ? `${name} can rejoin a class` : "You can rejoin a class",
        body: `The teacher let ${child ? name : "you"} back into the class ${where}.`,
        actionUrl: url,
      });
    }
  }
  return presenceFor(ctx);
}

/* ── the Education team: one class's attendance and chat (education.manage) ── */

export interface AdminClassroomDto {
  session: { id: string; title: string; startsAt: string; durationMin: number; status: string; chatClosed: boolean; isOn: boolean };
  enrolled: number;
  inClass: number;
  /** Everyone who joined, in the order they joined. */
  attendance: ClassParticipantDto[];
  /** The chat, oldest first (the latest page), hidden messages included and marked. */
  messages: Array<ClassMessageDto & { hiddenAt: string | null }>;
}

async function adminSession(courseId: string, sessionId: string) {
  const s = await prisma.courseSession.findFirst({
    where: { id: sessionId, course: { OR: [{ id: courseId }, { slug: courseId }] } },
    select: { id: true, courseId: true, title: true, startsAt: true, durationMin: true, status: true, chatClosed: true },
  });
  if (!s) throw new EducationError("That class isn't there any more.", 404);
  return s;
}

/** GET /api/admin/education/courses/[id]/sessions/[sessionId]/classroom */
export async function getClassroomAdmin(courseId: string, sessionId: string): Promise<AdminClassroomDto> {
  const s = await adminSession(courseId, sessionId);
  const now = Date.now();
  const [rows, enrolled, msgs] = await Promise.all([
    attendanceRows(s.id),
    prisma.courseEnrollment.count({ where: { courseId: s.courseId, status: "ACTIVE" } }),
    prisma.classMessage.findMany({
      where: { sessionId: s.id },
      orderBy: { createdAt: "desc" },
      take: CLASS_CHAT_LIMITS.page,
      select: { id: true, kind: true, body: true, authorName: true, isTeacher: true, answeredAt: true, hiddenAt: true, createdAt: true },
    }),
  ]);
  msgs.reverse();
  const attendance = rows.map((r) => participantOf(r, now));
  const ends = s.startsAt.getTime() + s.durationMin * 60_000;
  return {
    session: {
      id: s.id,
      title: s.title,
      startsAt: s.startsAt.toISOString(),
      durationMin: s.durationMin,
      status: s.status === "SCHEDULED" && ends < now ? "COMPLETED" : s.status,
      chatClosed: s.chatClosed,
      isOn: isOn(s, now),
    },
    enrolled,
    inClass: attendance.filter((p) => p.inClass).length,
    attendance,
    messages: msgs.map((m) => ({
      id: m.id,
      kind: m.kind,
      body: m.body,
      authorName: m.authorName,
      isTeacher: m.isTeacher,
      mine: false,
      answered: !!m.answeredAt,
      hidden: !!m.hiddenAt,
      hiddenAt: m.hiddenAt?.toISOString() ?? null,
      createdAt: m.createdAt.toISOString(),
    })),
  };
}

/** POST /api/admin/education/courses/[id]/sessions/[sessionId]/messages/[messageId] { action: "hide" | "show" }. */
export async function setClassMessageHiddenAdmin(courseId: string, sessionId: string, messageId: string, hidden: boolean): Promise<AdminClassroomDto> {
  const s = await adminSession(courseId, sessionId);
  const m = await prisma.classMessage.findFirst({ where: { id: messageId, sessionId: s.id }, select: { id: true, hiddenAt: true } });
  if (!m) throw new EducationError("That message isn't there any more.", 404);
  if (hidden !== !!m.hiddenAt) await prisma.classMessage.update({ where: { id: m.id }, data: { hiddenAt: hidden ? new Date() : null } });
  return getClassroomAdmin(courseId, sessionId);
}
