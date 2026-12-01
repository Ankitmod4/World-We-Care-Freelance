/**
 * Time-zone helpers for events. Events are entered and shown in the
 * organiser's IANA zone, not the device zone (content.md "Events").
 */

import { getT } from "@/lib/i18n";

/** The app language for Intl display (falls back to the device locale if the tag is unknown). */
function appLocale(): string | undefined {
  const l = getT().locale;
  try {
    new Intl.DateTimeFormat(l);
    return l;
  } catch {
    return undefined;
  }
}

/** The device's IANA zone ("Europe/London"), or "UTC". */
export const deviceTimeZone: string = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
})();

/** True when the runtime knows this IANA zone name. */
export function isValidTimeZone(tz: string): boolean {
  if (!tz.trim()) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
}

/** Milliseconds the zone is ahead of UTC at instant `ts`. */
function zoneOffset(ts: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(ts));
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
  return asUtc - Math.floor(ts / 1000) * 1000;
}

/**
 * "YYYY-MM-DD HH:mm" wall-clock time in `timeZone` → UTC ISO instant,
 * or null when the text or the zone is invalid.
 */
export function zonedInputToIso(value: string, timeZone: string): string | null {
  const m = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/);
  if (!m) return null;
  const [y, mo, d, h, mi] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  // Reject impossible dates such as 2026-02-31 (Date.UTC rolls them over).
  const check = new Date(wall);
  if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  const tz = timeZone.trim();
  if (!isValidTimeZone(tz)) return null;
  try {
    // Two passes settle the offset around DST changes.
    let ts = wall - zoneOffset(wall, tz);
    ts = wall - zoneOffset(ts, tz);
    return new Date(ts).toISOString();
  } catch {
    return null;
  }
}

/** Readable "Thu, Dec 10 · 6:30 PM" in `timeZone` (falls back to the device zone). */
export function zonedReadable(iso: string, timeZone?: string | null): string {
  const d = new Date(iso);
  const tz = timeZone && isValidTimeZone(timeZone) ? timeZone.trim() : undefined;
  const date = new Intl.DateTimeFormat(appLocale(), { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: tz }).format(d);
  const time = new Intl.DateTimeFormat(appLocale(), { hour: "numeric", minute: "2-digit", timeZone: tz }).format(d);
  return `${date} · ${time}`;
}

/** "SAT" weekday in the zone. */
export function zonedWeekday(iso: string, timeZone?: string | null): string {
  const tz = timeZone && isValidTimeZone(timeZone) ? timeZone : undefined;
  return new Intl.DateTimeFormat(appLocale(), { weekday: "short", timeZone: tz }).format(new Date(iso)).toUpperCase();
}

/** Month group label and sortable key ("December 2026", "2026-12") in the zone. */
export function zonedMonth(iso: string, timeZone?: string | null): { key: string; label: string } {
  const tz = timeZone && isValidTimeZone(timeZone) ? timeZone : undefined;
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "2-digit", timeZone: tz }).formatToParts(d);
  const y = parts.find((p) => p.type === "year")?.value ?? "";
  const mo = parts.find((p) => p.type === "month")?.value ?? "";
  return { key: `${y}-${mo}`, label: new Intl.DateTimeFormat(appLocale(), { month: "long", year: "numeric", timeZone: tz }).format(d) };
}

/** Has the event finished (or started, when it has no end)? */
export function eventIsPast(startsAt: string, endsAt: string | null): boolean {
  return new Date(endsAt ?? startsAt).getTime() < Date.now();
}

/** Short zone name for display: "Asia/Kolkata (GMT+5:30)". */
export function zoneLabel(timeZone: string, at: string): string {
  if (!isValidTimeZone(timeZone)) return timeZone;
  try {
    const name = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" })
      .formatToParts(new Date(at))
      .find((p) => p.type === "timeZoneName")?.value;
    return name && name !== timeZone ? `${timeZone.replace(/_/g, " ")} (${name})` : timeZone.replace(/_/g, " ");
  } catch {
    return timeZone;
  }
}
