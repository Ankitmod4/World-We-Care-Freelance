/**
 * Event reminders: the day before, and an hour before.
 *
 * Started by src/instrumentation.ts, so it needs no cron job. Each event is
 * claimed in the database before anybody is told, so two servers (or a
 * restart) never send the same reminder twice.
 */
import { prisma } from "./db";
import { maybeScanActivity } from "./activity-monitor";
import { tellAttendees } from "./events";
import { createManyUserNotifications } from "./notifications";
import { emailNotice } from "./member-emails";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const EVERY = 5 * MINUTE;

/** "Mon, Dec 21, 4:00 PM GMT+1": a class or event time in its own time zone, named. */
export const when = (startsAt: Date, timeZone: string) => {
  const f: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" };
  try {
    return startsAt.toLocaleString("en-US", { ...f, timeZone });
  } catch {
    return startsAt.toLocaleString("en-US", { ...f, timeZone: "UTC" });
  }
};

/** Which reminder is due, if any. An event an hour away skips the day one. */
export function dueReminder(
  e: { startsAt: Date; dayReminderAt: Date | null; hourReminderAt: Date | null },
  now: Date,
): "day" | "hour" | null {
  const left = e.startsAt.getTime() - now.getTime();
  if (left <= 0) return null;
  if (left <= HOUR + EVERY) return e.hourReminderAt ? null : "hour";
  if (left <= 24 * HOUR) return e.dayReminderAt ? null : "day";
  return null;
}

export async function sendDueReminders(now = new Date()): Promise<number> {
  const events = await prisma.event.findMany({
    where: { status: "APPROVED", startsAt: { gt: now, lte: new Date(now.getTime() + 24 * HOUR) }, hourReminderAt: null },
    select: { id: true, title: true, slug: true, startsAt: true, timezone: true, dayReminderAt: true, hourReminderAt: true },
  });
  let sent = 0;
  for (const e of events) {
    const due = dueReminder(e, now);
    if (!due) continue;
    const field = due === "day" ? "dayReminderAt" : "hourReminderAt";
    const claimed = await prisma.event.updateMany({ where: { id: e.id, [field]: null }, data: { [field]: now } });
    if (!claimed.count) continue;
    await tellAttendees(e.id, {
      type: "EVENT_REMINDER",
      title: due === "day" ? `Coming up: ${e.title}` : `Starting soon: ${e.title}`,
      body: when(e.startsAt, e.timezone),
      actionUrl: `/events/${e.slug}`,
    }, null, due === "day" ? "See the event" : undefined); // email the day before only; an hour before, the push is enough
    sent += 1;
  }
  return sent;
}

/**
 * Class reminders (Education): the day before and an hour before, to
 * everyone enrolled (a child's reminder goes to the parent) and to the
 * teacher. Same claim-first rule as events, so nobody hears it twice.
 */
export async function sendDueClassReminders(now = new Date()): Promise<number> {
  const sessions = await prisma.courseSession.findMany({
    where: {
      status: "SCHEDULED",
      startsAt: { gt: now, lte: new Date(now.getTime() + 24 * HOUR) },
      hourReminderAt: null,
      // Archived: no new students, but its classes still run for those enrolled.
      course: { status: { in: ["PUBLISHED", "ARCHIVED"] } },
    },
    select: {
      id: true,
      title: true,
      startsAt: true,
      dayReminderAt: true,
      hourReminderAt: true,
      course: { select: { id: true, slug: true, title: true, timezone: true, teacherId: true } },
    },
  });
  let sent = 0;
  for (const s of sessions) {
    const due = dueReminder(s, now);
    if (!due) continue;
    const field = due === "day" ? "dayReminderAt" : "hourReminderAt";
    const claimed = await prisma.courseSession.updateMany({ where: { id: s.id, [field]: null }, data: { [field]: now } });
    if (!claimed.count) continue;
    const enrolled = await prisma.courseEnrollment.findMany({
      where: { courseId: s.course.id, status: "ACTIVE" },
      select: { studentId: true },
    });
    const ids = [...new Set([...enrolled.map((e) => e.studentId), s.course.teacherId])];
    const notice = {
      type: "CLASS_REMINDER" as const,
      title: due === "day" ? `Class tomorrow: ${s.course.title}` : `Class starting soon: ${s.course.title}`,
      body: `${s.title} · ${when(s.startsAt, s.course.timezone)}`,
      actionUrl: `/education/courses/${s.course.slug}`,
    };
    await createManyUserNotifications(ids, notice);
    // Email the day before only; an hour before, the push is enough.
    if (due === "day") emailNotice(ids, { ...notice, actionLabel: "See the class" });
    sent += 1;
  }
  return sent;
}

const g = globalThis as { __eventReminders?: NodeJS.Timeout };

export function startEventReminders(): void {
  if (g.__eventReminders) return;
  const run = () => {
    void sendDueReminders().catch((err) => console.warn("[reminders]", err));
    void sendDueClassReminders().catch((err) => console.warn("[class reminders]", err));
    // Unusual activity: at most once an hour (lib/activity-monitor).
    void maybeScanActivity().catch((err) => console.warn("[activity]", err));
  };
  g.__eventReminders = setInterval(run, EVERY);
  g.__eventReminders.unref();
  run();
}
