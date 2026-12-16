/**
 * Education: flexible schedules — a teacher's weekly availability and
 * one-to-one booking (docs/features/education.md).
 *
 *  • A verified teacher sets the times they can take one-to-one classes:
 *    ranges per weekday ("Mon 09:00–12:00"), on their own clock. The zone
 *    is the teacher profile's, or the zone of the device they saved from.
 *    Ranges are wall-clock times, so "9am" stays 9am across a DST change.
 *  • A course marked `bookable` (with `bookingMinutes`, the class length)
 *    lets its enrolled learners — or a parent, for a child's place — ask
 *    for a time. Free times are the availability for the next four weeks,
 *    at least 12 hours ahead, minus the teacher's scheduled classes (any
 *    course) and the requests already waiting. Times are sent as UTC; the
 *    apps show them in the viewer's zone.
 *  • Each enrolment can have a few requests waiting at once.
 *  • The teacher accepts (a private CourseSession for that enrolment only:
 *    `enrollmentId` set, title "One-to-one with …"), or declines with a
 *    reply. Either side can cancel; cancelling an accepted one cancels its
 *    class. The other side is told each time.
 *
 * Private classes (CourseSession.enrollmentId) are seen, joined and counted
 * only for that enrolment's learner (or their parent) and the teacher:
 * `visibleSessions` is the filter every learner-facing query uses.
 */

import type { BookingStatus, Prisma } from "@prisma/client";
import { prisma } from "./db";
import { containsBannedWord } from "./banned-words";
import { notifyClassTime } from "./class-times";
import { EducationError, cleanTimezone, requireTeacher, teacherStatus } from "./teachers";
import { myLearners, pickLearner } from "./course-access";
import { utcToZonedInput, zonedToUtc } from "./timezone";

export const BOOKING_LIMITS = {
  /** Class lengths a teacher can offer, in minutes. */
  lengths: [30, 45, 60, 90, 120] as number[],
  defaultLength: 60,
  /** Weekly ranges per teacher. */
  rangesMax: 40,
  /** Shortest range, in minutes. */
  rangeMinMinutes: 30,
  /** Slots start every this many minutes inside a range. */
  stepMinutes: 30,
  /** A request must be at least this far ahead. */
  leadHours: 12,
  /** How far ahead learners can book. */
  horizonDays: 28,
  /** Requests waiting for the teacher, per enrolment. */
  pendingPerEnrollment: 3,
  noteMax: 500,
  replyMax: 500,
} as const;

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/* ── private classes: who sees what ───────────────────────────── */

/**
 * The sessions a viewer may see: every group class, plus the private
 * (one-to-one) classes of the given enrolments. Pass "all" for the teacher.
 */
export function visibleSessions(enrollmentIds: string[] | "all"): Prisma.CourseSessionWhereInput {
  if (enrollmentIds === "all") return {};
  return enrollmentIds.length ? { OR: [{ enrollmentId: null }, { enrollmentId: { in: enrollmentIds } }] } : { enrollmentId: null };
}

/** The viewer's active enrolment ids in a course (themself and their children). */
export async function myEnrollmentIds(courseId: string, userId: string | null): Promise<string[]> {
  if (!userId) return [];
  const rows = await prisma.courseEnrollment.findMany({ where: { courseId, studentId: userId, status: "ACTIVE" }, select: { id: true } });
  return rows.map((r) => r.id);
}

/* ── course settings ──────────────────────────────────────────── */

/** `bookable` / `bookingMinutes` from a course form, for prisma. Turning booking on without a length uses the default. */
export function bookingFields(
  input: { bookable?: unknown; bookingMinutes?: unknown },
  current?: { bookable: boolean; bookingMinutes: number | null },
): { bookable?: boolean; bookingMinutes?: number | null } {
  const out: { bookable?: boolean; bookingMinutes?: number | null } = {};
  if (input.bookable !== undefined) out.bookable = input.bookable === true;
  if (input.bookingMinutes !== undefined) {
    if (input.bookingMinutes === null || input.bookingMinutes === "") {
      out.bookingMinutes = null;
    } else {
      const n = typeof input.bookingMinutes === "number" ? input.bookingMinutes : Number(input.bookingMinutes);
      if (!BOOKING_LIMITS.lengths.includes(n)) {
        throw new EducationError(`A one-to-one class lasts ${BOOKING_LIMITS.lengths.join(", ")} minutes.`);
      }
      out.bookingMinutes = n;
    }
  }
  const on = out.bookable ?? current?.bookable ?? false;
  const minutes = out.bookingMinutes !== undefined ? out.bookingMinutes : (current?.bookingMinutes ?? null);
  if (on && !minutes) out.bookingMinutes = BOOKING_LIMITS.defaultLength;
  return out;
}

/* ── availability ─────────────────────────────────────────────── */

export interface AvailabilityRange {
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
  /** Minutes after midnight, on the teacher's clock. */
  startMinute: number;
  /** Up to 1440 (midnight at the end of the day). */
  endMinute: number;
}

export interface AvailabilityDto {
  /** The zone the saved ranges are in; null when none are saved. */
  timezone: string | null;
  /** The teacher profile's zone, used for the next save; null when not set (the device's zone is used). */
  profileTimezone: string | null;
  ranges: AvailabilityRange[];
  limits: { rangesMax: number; rangeMinMinutes: number; lengths: number[] };
}

const LIMITS_OUT = { rangesMax: BOOKING_LIMITS.rangesMax, rangeMinMinutes: BOOKING_LIMITS.rangeMinMinutes, lengths: BOOKING_LIMITS.lengths };

const byTime = (a: AvailabilityRange, b: AvailabilityRange) => a.weekday - b.weekday || a.startMinute - b.startMinute;

export async function getAvailability(teacherId: string): Promise<AvailabilityDto> {
  await requireTeacher(teacherId);
  const [rows, profile] = await Promise.all([
    prisma.teacherAvailability.findMany({ where: { teacherId }, select: { weekday: true, startMinute: true, endMinute: true, timezone: true } }),
    prisma.teacherProfile.findUnique({ where: { userId: teacherId }, select: { timezone: true } }),
  ]);
  return {
    timezone: rows[0]?.timezone ?? null,
    profileTimezone: cleanTimezone(profile?.timezone) ?? null,
    ranges: rows.map((r) => ({ weekday: r.weekday, startMinute: r.startMinute, endMinute: r.endMinute })).sort(byTime),
    limits: LIMITS_OUT,
  };
}

function hhmm(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

function cleanRanges(raw: unknown): AvailabilityRange[] {
  if (!Array.isArray(raw)) throw new EducationError("Send the times as a list.");
  if (raw.length > BOOKING_LIMITS.rangesMax) throw new EducationError(`Add up to ${BOOKING_LIMITS.rangesMax} time ranges.`);
  const out: AvailabilityRange[] = raw.map((r) => {
    const o = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
    const weekday = Number(o.weekday);
    const startMinute = Number(o.startMinute);
    const endMinute = Number(o.endMinute);
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) throw new EducationError("Pick a day of the week.");
    if (!Number.isInteger(startMinute) || !Number.isInteger(endMinute) || startMinute < 0 || endMinute > 1440 || startMinute % 5 || endMinute % 5) {
      throw new EducationError("Times must be on the clock, in 5-minute steps.");
    }
    if (endMinute - startMinute < BOOKING_LIMITS.rangeMinMinutes) {
      throw new EducationError(
        `${WEEKDAYS[weekday]} ${hhmm(startMinute)}: a range must end at least ${BOOKING_LIMITS.rangeMinMinutes} minutes after it starts.`,
      );
    }
    return { weekday, startMinute, endMinute };
  });
  out.sort(byTime);
  for (let i = 1; i < out.length; i++) {
    const a = out[i - 1];
    const b = out[i];
    if (a.weekday === b.weekday && b.startMinute < a.endMinute) {
      throw new EducationError(`Two of your times on ${WEEKDAYS[a.weekday]} overlap (${hhmm(a.startMinute)} and ${hhmm(b.startMinute)}).`);
    }
  }
  return out;
}

/** Replace the teacher's week. The zone: the teacher profile's, else the one the device sent, else UTC. */
export async function saveAvailability(teacherId: string, input: { ranges?: unknown; timezone?: unknown }): Promise<AvailabilityDto> {
  await requireTeacher(teacherId);
  const ranges = cleanRanges(input.ranges);
  const profile = await prisma.teacherProfile.findUnique({ where: { userId: teacherId }, select: { timezone: true } });
  const timezone = cleanTimezone(profile?.timezone) ?? cleanTimezone(input.timezone) ?? "UTC";
  await prisma.$transaction([
    prisma.teacherAvailability.deleteMany({ where: { teacherId } }),
    prisma.teacherAvailability.createMany({ data: ranges.map((r) => ({ teacherId, ...r, timezone })) }),
  ]);
  return getAvailability(teacherId);
}

/* ── free times ───────────────────────────────────────────────── */

type Interval = { start: number; end: number };

/** "YYYY-MM-DD" plus `n` days (calendar arithmetic, no zone). */
function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/**
 * Slot starts (ms) from weekly ranges in `timezone`, `lengthMin` long, from
 * `now + lead` to `now + horizon`, that don't overlap `busy`. Exported for tests.
 */
export function slotsFrom(
  ranges: AvailabilityRange[],
  timezone: string,
  lengthMin: number,
  busy: Interval[],
  now = Date.now(),
): number[] {
  if (!ranges.length) return [];
  const earliest = now + BOOKING_LIMITS.leadHours * HOUR;
  const latest = now + BOOKING_LIMITS.horizonDays * DAY;
  const today = utcToZonedInput(new Date(now), timezone).slice(0, 10);
  if (!today) return [];
  const out = new Set<number>();
  for (let i = 0; i <= BOOKING_LIMITS.horizonDays + 1; i++) {
    const day = addDays(today, i);
    const [y, m, d] = day.split("-").map(Number);
    const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    for (const r of ranges) {
      if (r.weekday !== weekday) continue;
      for (let min = r.startMinute; min + lengthMin <= r.endMinute; min += BOOKING_LIMITS.stepMinutes) {
        const wall = `${day}T${hhmm(min)}`;
        const at = zonedToUtc(wall, timezone);
        // A time the clocks skip (spring forward) doesn't exist that day.
        if (!at || utcToZonedInput(at, timezone) !== wall) continue;
        const start = at.getTime();
        const end = start + lengthMin * 60_000;
        if (start < earliest || start > latest) continue;
        if (busy.some((b) => start < b.end && b.start < end)) continue;
        out.add(start);
      }
    }
  }
  return [...out].sort((a, b) => a - b);
}

/** The teacher's scheduled classes (every course) and requests waiting, around the booking window. */
async function busyFor(teacherId: string, exceptBookingId?: string): Promise<Interval[]> {
  const from = new Date(Date.now() - 9 * HOUR);
  const to = new Date(Date.now() + (BOOKING_LIMITS.horizonDays + 2) * DAY);
  const [sessions, waiting] = await Promise.all([
    prisma.courseSession.findMany({
      where: { course: { teacherId }, status: "SCHEDULED", startsAt: { gt: from, lt: to } },
      select: { startsAt: true, durationMin: true },
    }),
    prisma.bookingRequest.findMany({
      where: { teacherId, status: "PENDING", startsAt: { gt: from, lt: to }, ...(exceptBookingId ? { id: { not: exceptBookingId } } : {}) },
      select: { startsAt: true, durationMin: true },
    }),
  ]);
  return [...sessions, ...waiting].map((x) => ({ start: x.startsAt.getTime(), end: x.startsAt.getTime() + x.durationMin * 60_000 }));
}

async function weekOf(teacherId: string): Promise<{ ranges: AvailabilityRange[]; timezone: string | null }> {
  const rows = await prisma.teacherAvailability.findMany({
    where: { teacherId },
    select: { weekday: true, startMinute: true, endMinute: true, timezone: true },
  });
  return { ranges: rows.map((r) => ({ weekday: r.weekday, startMinute: r.startMinute, endMinute: r.endMinute })), timezone: rows[0]?.timezone ?? null };
}

async function freeSlots(teacherId: string, lengthMin: number): Promise<number[]> {
  const week = await weekOf(teacherId);
  if (!week.ranges.length || !week.timezone) return [];
  return slotsFrom(week.ranges, week.timezone, lengthMin, await busyFor(teacherId));
}

/* ── shapes ───────────────────────────────────────────────────── */

export interface BookingDto {
  id: string;
  status: BookingStatus;
  /** Still PENDING, but its time has passed: the teacher never answered. */
  expired: boolean;
  startsAt: string;
  endsAt: string;
  durationMin: number;
  note: string | null;
  /** The teacher's reply when declining, or why it was cancelled. */
  reply: string | null;
  course: { id: string; slug: string; title: string };
  /** Who the class is for: the member, or a child (with their parent). */
  learner: { name: string; isChild: boolean; parentName: string | null };
  /** The account to message: the learner, or a child's parent. */
  contactId: string;
  /** The private class, once accepted. */
  sessionId: string | null;
  createdAt: string;
  decidedAt: string | null;
  /** The viewer is the teacher and can accept or decline. */
  canDecide: boolean;
  canCancel: boolean;
}

type BookingRow = Prisma.BookingRequestGetPayload<{ include: { course: { select: { id: true; slug: true; title: true } } } }>;

async function toDtos(rows: BookingRow[], viewerId: string): Promise<BookingDto[]> {
  if (!rows.length) return [];
  const enrolments = await prisma.courseEnrollment.findMany({
    where: { id: { in: [...new Set(rows.map((r) => r.enrollmentId))] } },
    select: { id: true, studentId: true, studentNameSnapshot: true, studentProfile: { select: { name: true } }, student: { select: { displayName: true } } },
  });
  const byId = new Map(enrolments.map((e) => [e.id, e]));
  // An accepted booking's class may have been moved or lengthened since: show the class as it stands.
  const sessionIds = rows.map((r) => r.sessionId).filter((x): x is string => !!x);
  const sessions = sessionIds.length
    ? await prisma.courseSession.findMany({ where: { id: { in: sessionIds } }, select: { id: true, startsAt: true, durationMin: true } })
    : [];
  const sessionById = new Map(sessions.map((x) => [x.id, x]));
  const now = Date.now();
  return rows.map((r) => {
    const e = byId.get(r.enrollmentId);
    const child = e?.studentProfile ?? null;
    const isTeacher = r.teacherId === viewerId;
    const cls = r.sessionId ? sessionById.get(r.sessionId) : undefined;
    const startsAt = cls?.startsAt ?? r.startsAt;
    const durationMin = cls?.durationMin ?? r.durationMin;
    const future = startsAt.getTime() > now;
    return {
      id: r.id,
      status: r.status,
      expired: r.status === "PENDING" && !future,
      startsAt: startsAt.toISOString(),
      endsAt: new Date(startsAt.getTime() + durationMin * 60_000).toISOString(),
      durationMin,
      note: r.note,
      reply: r.reply,
      course: { id: r.course.id, slug: r.course.slug, title: r.course.title },
      learner: {
        name: child?.name ?? e?.student?.displayName ?? e?.studentNameSnapshot ?? "Learner",
        isChild: !!child,
        parentName: child ? (e?.student?.displayName ?? null) : null,
      },
      contactId: e?.studentId ?? r.requestedById,
      sessionId: r.sessionId,
      createdAt: r.createdAt.toISOString(),
      decidedAt: r.decidedAt?.toISOString() ?? null,
      canDecide: isTeacher && r.status === "PENDING" && future,
      canCancel: (r.status === "PENDING" || r.status === "ACCEPTED") && future,
    };
  });
}

const WITH_COURSE = { course: { select: { id: true, slug: true, title: true } } } as const;

/* ── a course's booking page ──────────────────────────────────── */

export interface CourseBookingsDto {
  course: { id: string; slug: string; title: string };
  role: "teacher" | "learner";
  bookable: boolean;
  /** New requests can be made now. */
  open: boolean;
  /** Why not, when `open` is false and the course is bookable. */
  closedReason: string | null;
  durationMin: number;
  /** The zone the teacher's availability is in (null when they haven't set any). */
  teacherTimezone: string | null;
  /** Free times, UTC, soonest first. Empty for the teacher. */
  slots: Array<{ startsAt: string; endsAt: string }>;
  /** The viewer's learners on this course, with how many requests each has waiting. Empty for the teacher. */
  learners: Array<{ key: string; name: string; isChild: boolean; pending: number }>;
  limits: { pendingPerEnrollment: number; noteMax: number; leadHours: number; horizonDays: number };
  /** The viewer's requests on this course (the teacher: everyone's), newest time first. */
  requests: BookingDto[];
}

async function bookingCourse(idOrSlug: string) {
  const c = await prisma.course.findFirst({
    where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    select: { id: true, slug: true, title: true, status: true, teacherId: true, bookable: true, bookingMinutes: true, timezone: true },
  });
  if (!c) throw new EducationError("That course isn't there any more.", 404);
  return c;
}

export async function courseBookings(idOrSlug: string, userId: string): Promise<CourseBookingsDto> {
  const c = await bookingCourse(idOrSlug);
  const isTeacher = c.teacherId === userId;
  if (isTeacher) await requireTeacher(userId);
  const learners = isTeacher || (c.status !== "PUBLISHED" && c.status !== "ARCHIVED") ? [] : await myLearners(c.id, userId);
  if (!isTeacher && !learners.length) throw new EducationError("Booking a one-to-one class is for learners enrolled in this course.", 403);

  const length = c.bookingMinutes ?? BOOKING_LIMITS.defaultLength;
  const week = await weekOf(c.teacherId);
  const teacherOk = isTeacher || (await teacherStatus(c.teacherId)).verified;
  const closedReason = !c.bookable
    ? null
    : !teacherOk
      ? "The teacher can't take classes right now."
      : c.status !== "PUBLISHED" && c.status !== "ARCHIVED"
        ? "This course isn't live."
        : !week.ranges.length
          ? "The teacher hasn't set the times they're free yet."
          : null;
  const open = c.bookable && !closedReason;
  const slots = open && !isTeacher ? slotsFrom(week.ranges, week.timezone ?? "UTC", length, await busyFor(c.teacherId)) : [];

  const ids = learners.map((l) => l.enrollmentId);
  const [rows, pending] = await Promise.all([
    prisma.bookingRequest.findMany({
      where: { courseId: c.id, ...(isTeacher ? {} : { enrollmentId: { in: ids } }) },
      orderBy: { startsAt: "desc" },
      take: 100,
      include: WITH_COURSE,
    }),
    ids.length
      ? prisma.bookingRequest.groupBy({
          by: ["enrollmentId"],
          where: { enrollmentId: { in: ids }, status: "PENDING", startsAt: { gt: new Date() } },
          _count: { _all: true },
        })
      : Promise.resolve([] as Array<{ enrollmentId: string; _count: { _all: number } }>),
  ]);
  const pendingBy = new Map(pending.map((p) => [p.enrollmentId, p._count._all]));
  return {
    course: { id: c.id, slug: c.slug, title: c.title },
    role: isTeacher ? "teacher" : "learner",
    bookable: c.bookable,
    open,
    closedReason,
    durationMin: length,
    teacherTimezone: week.timezone,
    slots: slots.map((s) => ({ startsAt: new Date(s).toISOString(), endsAt: new Date(s + length * 60_000).toISOString() })),
    learners: learners.map((l) => ({ key: l.key, name: l.name, isChild: l.isChild, pending: pendingBy.get(l.enrollmentId) ?? 0 })),
    limits: {
      pendingPerEnrollment: BOOKING_LIMITS.pendingPerEnrollment,
      noteMax: BOOKING_LIMITS.noteMax,
      leadHours: BOOKING_LIMITS.leadHours,
      horizonDays: BOOKING_LIMITS.horizonDays,
    },
    requests: await toDtos(rows, userId),
  };
}

async function cleanText(v: unknown, max: number, what: string): Promise<string | null> {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") throw new EducationError(`The ${what} must be text.`);
  const s = v.trim();
  if (!s) return null;
  if (s.length > max) throw new EducationError(`Keep the ${what} under ${max} characters.`);
  if (await containsBannedWord(s)) throw new EducationError(`Your ${what} contains a word that isn't allowed on World We Care. Please reword it.`);
  return s;
}

/** A learner (or parent) asks for one of the free times. */
export async function requestBooking(
  idOrSlug: string,
  user: { id: string; displayName: string },
  input: { learner?: unknown; startsAt?: unknown; note?: unknown },
): Promise<CourseBookingsDto> {
  const c = await bookingCourse(idOrSlug);
  if (c.teacherId === user.id) throw new EducationError("This is your own course.");
  if (c.status !== "PUBLISHED" && c.status !== "ARCHIVED") throw new EducationError("This course isn't live.", 403);
  if (!c.bookable) throw new EducationError("This course doesn't take one-to-one bookings.", 403);
  if (!(await teacherStatus(c.teacherId)).verified) throw new EducationError("The teacher can't take classes right now.", 403);
  const learners = await myLearners(c.id, user.id);
  if (!learners.length) throw new EducationError("Booking a one-to-one class is for learners enrolled in this course.", 403);
  const learner = pickLearner(learners, input.learner);

  const at = typeof input.startsAt === "string" || typeof input.startsAt === "number" ? new Date(input.startsAt) : null;
  if (!at || Number.isNaN(at.getTime())) throw new EducationError("Pick a time.");
  const note = await cleanText(input.note, BOOKING_LIMITS.noteMax, "note");

  const waiting = await prisma.bookingRequest.count({
    where: { enrollmentId: learner.enrollmentId, status: "PENDING", startsAt: { gt: new Date() } },
  });
  if (waiting >= BOOKING_LIMITS.pendingPerEnrollment) {
    throw new EducationError(
      `${learner.isChild ? `${learner.name} already has` : "You already have"} ${BOOKING_LIMITS.pendingPerEnrollment} requests waiting for the teacher. Wait for an answer, or cancel one.`,
      429,
    );
  }

  const length = c.bookingMinutes ?? BOOKING_LIMITS.defaultLength;
  const free = await freeSlots(c.teacherId, length);
  if (!free.includes(at.getTime())) throw new EducationError("That time isn't free any more. Pick another.", 409);

  const row = await prisma.bookingRequest.create({
    data: { courseId: c.id, teacherId: c.teacherId, enrollmentId: learner.enrollmentId, requestedById: user.id, startsAt: at, durationMin: length, note },
  });
  // Two people asking for the same time at once: the first one keeps it.
  const end = new Date(at.getTime() + length * 60_000);
  const clash = await prisma.bookingRequest.findFirst({
    where: {
      teacherId: c.teacherId,
      status: "PENDING",
      id: { not: row.id },
      createdAt: { lte: row.createdAt },
      startsAt: { lt: end, gt: new Date(at.getTime() - 8 * HOUR) },
    },
    select: { startsAt: true, durationMin: true },
  });
  if (clash && clash.startsAt.getTime() + clash.durationMin * 60_000 > at.getTime()) {
    await prisma.bookingRequest.delete({ where: { id: row.id } });
    throw new EducationError("That time was just taken. Pick another.", 409);
  }

  // The time in the teacher's own zone (lib/class-times), or the course's, named.
  await notifyClassTime([c.teacherId], at, c.timezone, {
    type: "COURSE_UPDATE",
    title: learner.isChild
      ? `${user.displayName} asked for a one-to-one class for ${learner.name} in "${c.title.slice(0, 60)}"`
      : `${user.displayName} asked for a one-to-one class in "${c.title.slice(0, 60)}"`,
    body: (when) => `${when}${note ? ` · ${note.slice(0, 100)}` : ""}`,
    actionUrl: "/education/teach/bookings",
  });
  return courseBookings(c.id, user.id);
}

/* ── the teacher's inbox ──────────────────────────────────────── */

export interface BookingInboxDto {
  /** Waiting for an answer, soonest first. */
  pending: BookingDto[];
  /** Accepted and still to come, soonest first. */
  upcoming: BookingDto[];
  /** Declined, cancelled, expired or held, latest first (the last 60 days, up to 50). */
  past: BookingDto[];
}

export async function teacherInbox(teacherId: string): Promise<BookingInboxDto> {
  await requireTeacher(teacherId);
  const now = new Date();
  const [open, past] = await Promise.all([
    prisma.bookingRequest.findMany({
      where: { teacherId, status: { in: ["PENDING", "ACCEPTED"] }, startsAt: { gt: now } },
      orderBy: { startsAt: "asc" },
      take: 300,
      include: WITH_COURSE,
    }),
    prisma.bookingRequest.findMany({
      where: {
        teacherId,
        updatedAt: { gt: new Date(now.getTime() - 60 * DAY) },
        OR: [{ status: { in: ["DECLINED", "CANCELLED"] } }, { startsAt: { lte: now } }],
      },
      orderBy: { startsAt: "desc" },
      take: 50,
      include: WITH_COURSE,
    }),
  ]);
  const [openDtos, pastDtos] = await Promise.all([toDtos(open, teacherId), toDtos(past, teacherId)]);
  return {
    pending: openDtos.filter((b) => b.status === "PENDING"),
    upcoming: openDtos.filter((b) => b.status === "ACCEPTED"),
    past: pastDtos,
  };
}

/** How many requests are waiting for the teacher (for a badge). */
export async function pendingBookingCount(teacherId: string): Promise<number> {
  return prisma.bookingRequest.count({ where: { teacherId, status: "PENDING", startsAt: { gt: new Date() } } });
}

/* ── answering and cancelling ─────────────────────────────────── */

function cleanMeetingUrl(v: unknown): string | null {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string" || v.length > 500) throw new EducationError("That meeting link isn't valid.");
  try {
    const u = new URL(v.trim());
    if (u.protocol !== "https:") throw new Error();
    return u.toString();
  } catch {
    throw new EducationError("The meeting link must start with https://.");
  }
}

/**
 * { action: "accept", meetingUrl? } · { action: "decline", reply? } (the teacher)
 * { action: "cancel", reason? } (the teacher, or the learner's account).
 */
export async function actOnBooking(
  bookingId: string,
  user: { id: string; displayName: string },
  input: { action?: unknown; reply?: unknown; reason?: unknown; meetingUrl?: unknown },
): Promise<BookingDto> {
  const b = await prisma.bookingRequest.findUnique({
    where: { id: bookingId },
    include: { course: { select: { id: true, slug: true, title: true, status: true, timezone: true } } },
  });
  if (!b) throw new EducationError("That request isn't there any more.", 404);
  const e = await prisma.courseEnrollment.findUnique({
    where: { id: b.enrollmentId },
    select: { id: true, studentId: true, status: true, studentNameSnapshot: true, studentProfile: { select: { name: true } }, student: { select: { displayName: true } } },
  });
  const isTeacher = b.teacherId === user.id;
  const isLearner = !!e && e.studentId === user.id;
  if (!isTeacher && !isLearner) throw new EducationError("That request isn't yours.", 403);
  const learnerName = e?.studentProfile?.name ?? e?.student?.displayName ?? e?.studentNameSnapshot ?? "your student";
  /** Tell one account, with the class time in their own zone (lib/class-times). */
  const tell = (to: string, title: string, extra: string | null, actionUrl: string) =>
    notifyClassTime([to], b.startsAt, b.course.timezone, {
      type: "COURSE_UPDATE",
      title,
      body: (when) => `${when}${extra ? ` · ${extra.slice(0, 120)}` : ""}`,
      actionUrl,
      emailLabel: "See the class",
    });
  const courseTitle = b.course.title.slice(0, 60);
  const learnerUrl = `/education/courses/${b.course.slug}`;
  const action = String(input.action ?? "");
  // An accepted booking's class may have been moved since: go by the class's time.
  const cls = b.sessionId ? await prisma.courseSession.findUnique({ where: { id: b.sessionId }, select: { startsAt: true } }) : null;
  const future = (cls?.startsAt ?? b.startsAt).getTime() > Date.now();
  const done = async () => (await toDtos([(await prisma.bookingRequest.findUnique({ where: { id: b.id }, include: WITH_COURSE }))!], user.id))[0];

  if (action === "accept") {
    if (!isTeacher) throw new EducationError("Only the teacher can accept it.", 403);
    await requireTeacher(user.id);
    if (b.status !== "PENDING") throw new EducationError("This request has already been answered.", 409);
    if (!future) throw new EducationError("This time has passed.");
    if (b.course.status === "REMOVED") throw new EducationError("This course was taken down by the Education team.", 403);
    if (e?.status !== "ACTIVE") throw new EducationError("This learner isn't enrolled any more.");
    const meetingUrl = cleanMeetingUrl(input.meetingUrl);
    const start = b.startsAt.getTime();
    const end = start + b.durationMin * 60_000;
    const busy = await prisma.courseSession.findMany({
      where: { course: { teacherId: b.teacherId }, status: "SCHEDULED", startsAt: { lt: new Date(end), gt: new Date(start - 9 * HOUR) } },
      select: { startsAt: true, durationMin: true },
    });
    if (busy.some((s) => s.startsAt.getTime() + s.durationMin * 60_000 > start)) {
      throw new EducationError("You already have a class at that time. Decline this one, or cancel the other class first.", 409);
    }
    const accepted = await prisma.$transaction(async (tx) => {
      const claimed = await tx.bookingRequest.updateMany({ where: { id: b.id, status: "PENDING" }, data: { status: "ACCEPTED", decidedAt: new Date() } });
      if (!claimed.count) return false;
      const s = await tx.courseSession.create({
        data: {
          courseId: b.courseId,
          enrollmentId: b.enrollmentId,
          title: `One-to-one with ${learnerName}`.slice(0, 160),
          startsAt: b.startsAt,
          durationMin: b.durationMin,
          status: "SCHEDULED",
          meetingUrl,
        },
        select: { id: true },
      });
      await tx.bookingRequest.update({ where: { id: b.id }, data: { sessionId: s.id } });
      return true;
    });
    if (!accepted) throw new EducationError("This request has already been answered.", 409);
    await tell(
      e.studentId,
      e.studentProfile ? `${learnerName}'s one-to-one class in "${courseTitle}" is booked` : `Your one-to-one class in "${courseTitle}" is booked`,
      null,
      learnerUrl,
    );
    return done();
  }

  if (action === "decline") {
    if (!isTeacher) throw new EducationError("Only the teacher can decline it.", 403);
    if (b.status !== "PENDING") throw new EducationError("This request has already been answered.", 409);
    const reply = await cleanText(input.reply, BOOKING_LIMITS.replyMax, "reply");
    const claimed = await prisma.bookingRequest.updateMany({ where: { id: b.id, status: "PENDING" }, data: { status: "DECLINED", reply, decidedAt: new Date() } });
    if (!claimed.count) throw new EducationError("This request has already been answered.", 409);
    if (e) {
      await tell(e.studentId, `The teacher can't take the one-to-one class you asked for in "${courseTitle}"`, reply, learnerUrl);
    }
    return done();
  }

  if (action === "cancel") {
    if (b.status !== "PENDING" && b.status !== "ACCEPTED") throw new EducationError("This request is already closed.", 409);
    if (!future) throw new EducationError("This class has already started.");
    const reason = await cleanText(input.reason ?? input.reply, BOOKING_LIMITS.replyMax, "reason");
    const wasAccepted = b.status === "ACCEPTED";
    const claimed = await prisma.bookingRequest.updateMany({
      where: { id: b.id, status: b.status },
      data: { status: "CANCELLED", reply: reason, decidedAt: new Date() },
    });
    if (!claimed.count) throw new EducationError("This request changed meanwhile. Refresh and try again.", 409);
    if (wasAccepted && b.sessionId) {
      await prisma.courseSession.updateMany({
        where: { id: b.sessionId, status: "SCHEDULED" },
        data: { status: "CANCELLED", cancelledReason: reason ?? (isTeacher ? "Cancelled by the teacher." : "Cancelled by the learner.") },
      });
    }
    const to = isTeacher ? e?.studentId : b.teacherId;
    if (to && to !== user.id) {
      await tell(
        to,
        isTeacher
          ? wasAccepted
            ? `The teacher cancelled the one-to-one class in "${courseTitle}"`
            : `The teacher can't take the one-to-one class you asked for in "${courseTitle}"`
          : wasAccepted
            ? `${user.displayName} cancelled the one-to-one class with ${learnerName} in "${courseTitle}"`
            : `${user.displayName} withdrew a one-to-one request in "${courseTitle}"`,
        reason,
        isTeacher ? learnerUrl : "/education/teach/bookings",
      );
    }
    return done();
  }

  throw new EducationError("Unknown action.");
}

/**
 * A private class cancelled from the course's class list (courses.ts):
 * its accepted request closes too, so the inbox and the learner agree.
 */
export async function closeBookingForSession(sessionId: string, reason: string | null): Promise<void> {
  await prisma.bookingRequest
    .updateMany({ where: { sessionId, status: "ACCEPTED" }, data: { status: "CANCELLED", reply: reason, decidedAt: new Date() } })
    .catch(() => undefined);
}

/**
 * For a learner: course material attached to someone else's booked one-to-one
 * class (its recording, say) stays out of their list. The teacher sees all.
 */
export async function materialVisibility(courseId: string, userId: string, role: "teacher" | "learner"): Promise<Prisma.CourseMaterialWhereInput> {
  if (role === "teacher") return {};
  const mine = await myEnrollmentIds(courseId, userId);
  return { OR: [{ sessionId: null }, { session: { enrollmentId: null } }, ...(mine.length ? [{ session: { enrollmentId: { in: mine } } }] : [])] };
}
