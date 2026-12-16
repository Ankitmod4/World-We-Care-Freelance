/**
 * Class times in the RECIPIENT'S time zone, for reminders and "class
 * moved" notices (Education).
 *
 * Each member may set a time zone (User.timezone, Settings; also used by
 * the daily digest). A notice about a class states the time in that
 * zone. A member without one gets the course's zone (the teacher's,
 * Course.timezone), and the notice says so, so nobody reads a Dublin
 * time as their own.
 *
 * Notices are grouped by the text each person gets, so a class with a
 * hundred students in three zones is three notification batches, not a
 * hundred.
 */

import { prisma } from "./db";
import { createManyUserNotifications } from "./notifications";
import { emailNotice } from "./member-emails";
import type { UserNotifType } from "@prisma/client";

/** A valid IANA zone, or null. */
export function validZone(z: string | null | undefined): string | null {
  if (!z) return null;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: z });
    return z;
  } catch {
    return null;
  }
}

/** "Mon, Dec 21, 4:00 PM GMT+1" in that zone. */
function inZone(at: Date, timeZone: string): string {
  const f: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" };
  try {
    return at.toLocaleString("en-US", { ...f, timeZone });
  } catch {
    return at.toLocaleString("en-US", { ...f, timeZone: "UTC" });
  }
}

/**
 * The class time for one reader: in their own zone ("… (Europe/Paris)"),
 * or, without one, in the course's zone saying that it is.
 */
export function classTimeFor(at: Date, memberZone: string | null, courseZone: string): string {
  const own = validZone(memberZone);
  if (own) return `${inZone(at, own)} (${own})`;
  const course = validZone(courseZone) ?? "UTC";
  return `${inZone(at, course)} (the course's time zone, ${course}; set yours in Settings)`;
}

/** Each member's saved zone (null when unset). */
export async function memberZones(userIds: string[]): Promise<Map<string, string | null>> {
  const ids = [...new Set(userIds)].filter(Boolean);
  if (!ids.length) return new Map();
  const rows = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, timezone: true } });
  return new Map(rows.map((r) => [r.id, r.timezone]));
}

export interface ClassNotice {
  type: UserNotifType;
  title: string;
  actionUrl: string;
  /** Builds the body from the class time as this reader should see it. */
  body: (when: string) => string;
  /** Also email it, with this button label. */
  emailLabel?: string;
}

/** Send a notice about a class to these members, each with the time in their zone. */
export async function notifyClassTime(userIds: string[], at: Date, courseZone: string, notice: ClassNotice): Promise<void> {
  const ids = [...new Set(userIds)].filter(Boolean);
  if (!ids.length) return;
  const zones = await memberZones(ids);
  const groups = new Map<string, string[]>();
  for (const id of ids) {
    const body = notice.body(classTimeFor(at, zones.get(id) ?? null, courseZone));
    groups.set(body, [...(groups.get(body) ?? []), id]);
  }
  for (const [body, group] of groups) {
    const n = { type: notice.type, title: notice.title, body, actionUrl: notice.actionUrl };
    await createManyUserNotifications(group, n);
    if (notice.emailLabel) emailNotice(group, { ...n, actionLabel: notice.emailLabel });
  }
}

/**
 * Who hears about a class: everyone with an active place (a child's
 * notice goes to the parent), or, for a booked one-to-one class, only
 * the learner it was booked for. Not the teacher.
 */
export async function classAudience(courseId: string, sessionEnrollmentId: string | null): Promise<string[]> {
  const rows = await prisma.courseEnrollment.findMany({
    where: { courseId, status: "ACTIVE", ...(sessionEnrollmentId ? { id: sessionEnrollmentId } : {}) },
    select: { studentId: true },
  });
  return [...new Set(rows.map((r) => r.studentId))];
}
