/**
 * Event reminders: the day before, and an hour before.
 *
 * Started by src/instrumentation.ts, so it needs no cron job. Each event is
 * claimed in the database before anybody is told, so two servers (or a
 * restart) never send the same reminder twice.
 */
import { prisma } from "./db";
import { tellAttendees } from "./events";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const EVERY = 5 * MINUTE;

const when = (startsAt: Date, timeZone: string) => {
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

const g = globalThis as { __eventReminders?: NodeJS.Timeout };

export function startEventReminders(): void {
  if (g.__eventReminders) return;
  const run = () => void sendDueReminders().catch((err) => console.warn("[reminders]", err));
  g.__eventReminders = setInterval(run, EVERY);
  g.__eventReminders.unref();
  run();
}
