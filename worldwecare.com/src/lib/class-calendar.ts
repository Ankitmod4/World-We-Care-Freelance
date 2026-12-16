/**
 * Classes as calendar files (.ics, RFC 5545): "Add to calendar" on one
 * class, and "Download my classes" for every upcoming class of the
 * member and their children.
 *
 * Times go out in UTC ("…Z"), so every calendar app shows them in its
 * own zone. The meeting link is never in the file: learners join through
 * the class page (time window, attendance, recording consent), so the
 * event links to that page instead.
 *
 * The app's phone browser has no session, so it asks for a short link
 * (POST) signed for one member AND one file: a link for one class can't
 * be reused to fetch someone's whole timetable. The link dies after ten
 * minutes or with a password change, like "Download my data".
 */

import { prisma } from "./db";
import { EducationError } from "./teachers";
import { courseAccess } from "./course-access";
import { issueToken, verifyTokenDetailed, type SessionCookie } from "./session";

export const CALENDAR_LINK_MINUTES = 10;

/* ── the file format ──────────────────────────────────────────── */

export interface CalendarClass {
  id: string;
  title: string;
  courseTitle: string;
  courseSlug: string;
  startsAt: Date;
  durationMin: number;
  /** Who it's for, when it isn't just the member: "Mia", "You and Mia". */
  forWhom?: string | null;
  recorded?: boolean;
}

function esc(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

function stamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Lines longer than 75 octets are folded (CRLF + space), without splitting a character. */
function fold(line: string): string {
  const bytes = (s: string) => Buffer.byteLength(s, "utf8");
  if (bytes(line) <= 75) return line;
  const parts: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (bytes(cur + ch) > (parts.length ? 74 : 75)) {
      parts.push(cur);
      cur = ch;
    } else cur += ch;
  }
  if (cur) parts.push(cur);
  return parts.join("\r\n ");
}

export function buildIcs(classes: CalendarClass[], baseUrl: string, calendarName: string): string {
  const now = stamp(new Date());
  const host = (() => {
    try {
      return new URL(baseUrl).hostname || "worldwecare";
    } catch {
      return "worldwecare";
    }
  })();
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//World We Care//Classes//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(calendarName)}`,
  ];
  for (const c of classes) {
    const url = `${baseUrl.replace(/\/$/, "")}/education/courses/${encodeURIComponent(c.courseSlug)}/classes/${encodeURIComponent(c.id)}`;
    const about = [
      c.courseTitle,
      c.forWhom ? `For: ${c.forWhom}` : null,
      c.recorded ? "This class is recorded. You'll be asked to agree when you join." : null,
      `Join from the class page: ${url}`,
    ]
      .filter(Boolean)
      .join("\n");
    lines.push(
      "BEGIN:VEVENT",
      `UID:class-${c.id}@${host}`,
      `DTSTAMP:${now}`,
      `DTSTART:${stamp(c.startsAt)}`,
      `DTEND:${stamp(new Date(c.startsAt.getTime() + c.durationMin * 60_000))}`,
      `SUMMARY:${esc(`${c.title} (${c.courseTitle})`)}`,
      `DESCRIPTION:${esc(about)}`,
      `URL:${url}`,
      "STATUS:CONFIRMED",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(c.title)}`,
      "TRIGGER:-PT15M",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

export function icsResponseHeaders(filename: string): Record<string, string> {
  return {
    "Content-Type": "text/calendar; charset=utf-8",
    "Content-Disposition": `attachment; filename="${filename.replace(/[^A-Za-z0-9._-]/g, "-")}"`,
    "Cache-Control": "no-store",
  };
}

/* ── what goes in ─────────────────────────────────────────────── */

/** One class, for the teacher or a learner who may attend it. */
export async function classForCalendar(courseIdOrSlug: string, sessionId: string, userId: string): Promise<CalendarClass> {
  const { course, role, learners } = await courseAccess(courseIdOrSlug, userId);
  const s = await prisma.courseSession.findFirst({
    where: { id: sessionId, courseId: course.id },
    select: { id: true, title: true, startsAt: true, durationMin: true, status: true, recorded: true, enrollmentId: true },
  });
  // A booked one-to-one is only its learner's (and the teacher's).
  if (!s || (role === "learner" && s.enrollmentId && !learners.some((l) => l.enrollmentId === s.enrollmentId))) {
    throw new EducationError("That class isn't there any more.", 404);
  }
  if (s.status === "CANCELLED") throw new EducationError("This class was cancelled.");
  const who = role === "learner" ? learners.filter((l) => !s.enrollmentId || l.enrollmentId === s.enrollmentId) : [];
  return {
    id: s.id,
    title: s.title,
    courseTitle: course.title,
    courseSlug: course.slug,
    startsAt: s.startsAt,
    durationMin: s.durationMin,
    recorded: s.recorded,
    forWhom: who.some((l) => l.isChild) ? who.map((l) => (l.isChild ? l.name : "You")).join(", ") : null,
  };
}

/** Every class still to come (or on now) for the member and their children. */
export async function myUpcomingClasses(userId: string): Promise<CalendarClass[]> {
  const places = await prisma.courseEnrollment.findMany({
    where: { studentId: userId, status: "ACTIVE", course: { status: { in: ["PUBLISHED", "ARCHIVED"] } } },
    take: 400,
    select: { id: true, courseId: true, learnerKey: true, studentProfile: { select: { name: true } }, course: { select: { slug: true, title: true } } },
  });
  if (!places.length) return [];
  const ids = new Set(places.map((p) => p.id));
  const sessions = await prisma.courseSession.findMany({
    where: {
      courseId: { in: [...new Set(places.map((p) => p.courseId))] },
      status: "SCHEDULED",
      // Classes on now too: a class lasts at most a few hours.
      startsAt: { gt: new Date(Date.now() - 6 * 3600_000) },
    },
    orderBy: { startsAt: "asc" },
    take: 500,
    select: { id: true, title: true, startsAt: true, durationMin: true, recorded: true, courseId: true, enrollmentId: true },
  });
  const now = Date.now();
  return sessions
    .filter((s) => s.startsAt.getTime() + s.durationMin * 60_000 > now && (!s.enrollmentId || ids.has(s.enrollmentId)))
    .map((s) => {
      const who = places.filter((p) => p.courseId === s.courseId && (!s.enrollmentId || p.id === s.enrollmentId));
      const course = who[0]?.course ?? places.find((p) => p.courseId === s.courseId)!.course;
      return {
        id: s.id,
        title: s.title,
        courseTitle: course.title,
        courseSlug: course.slug,
        startsAt: s.startsAt,
        durationMin: s.durationMin,
        recorded: s.recorded,
        forWhom: who.some((p) => p.studentProfile) ? who.map((p) => p.studentProfile?.name ?? "You").join(", ") : null,
      };
    });
}

/* ── short links for the app ──────────────────────────────────── */

/** "all" for Download my classes, or "<sessionId>" for one class. */
function linkKey(scope: string): SessionCookie {
  return {
    name: "wwc-class-calendar",
    secret: `${process.env.USER_SESSION_SECRET ?? "dev-user-fallback-do-not-use-in-production"}:class-calendar-v1:${scope}`,
  };
}

export async function calendarToken(userId: string, scope: string): Promise<string> {
  return issueToken(linkKey(scope), userId);
}

/** The member a link was made for, or null when it's wrong, old, or from before a password change. */
export async function memberFromCalendarToken(token: string, scope: string): Promise<string | null> {
  const v = await verifyTokenDetailed(linkKey(scope), token);
  if (!v || Date.now() - v.issuedAt > CALENDAR_LINK_MINUTES * 60_000) return null;
  const user = await prisma.user.findUnique({ where: { id: v.subjectId }, select: { sessionsValidFrom: true, isActive: true, bannedAt: true } });
  if (!user || !user.isActive || user.bannedAt) return null;
  if (user.sessionsValidFrom && v.issuedAt < user.sessionsValidFrom.getTime()) return null;
  return v.subjectId;
}
