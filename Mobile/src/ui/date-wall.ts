/**
 * Wall-clock date helpers for `DateTimeField` and the forms that use it.
 *
 * A "wall" time is the calendar date and clock time someone reads in a given
 * IANA zone ("2026-12-06 10:00" in America/New_York). Without a zone the
 * device's local time is used. The zone maths is the same as the admin event
 * editor's (two passes settle the offset across a DST change).
 */

export interface WallTime {
  y: number;
  /** 1–12 */
  mo: number;
  d: number;
  /** 0–23 */
  h: number;
  mi: number;
}

/** True when the runtime knows this IANA zone name. */
export function isValidTimeZone(tz: string | null | undefined): tz is string {
  if (!tz || !tz.trim()) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
}

/** The zone to use: the trimmed name when valid, otherwise undefined (device local). */
function zoneOrLocal(tz: string | null | undefined): string | undefined {
  return isValidTimeZone(tz) ? tz.trim() : undefined;
}

/** Wall-clock parts of an instant in `tz` (device local without a valid zone). */
export function toWall(date: Date, tz?: string | null): WallTime {
  const zone = zoneOrLocal(tz);
  if (!zone) {
    return { y: date.getFullYear(), mo: date.getMonth() + 1, d: date.getDate(), h: date.getHours(), mi: date.getMinutes() };
  }
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { y: get("year"), mo: get("month"), d: get("day"), h: get("hour") % 24, mi: get("minute") };
}

/** A wall-clock time in `tz` (device local without a valid zone) → the instant. */
export function fromWall(w: WallTime, tz?: string | null): Date {
  const zone = zoneOrLocal(tz);
  if (!zone) return new Date(w.y, w.mo - 1, w.d, w.h, w.mi);
  const wall = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi);
  const offset = (at: number) => {
    const p = toWall(new Date(at), zone);
    return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi) - Math.floor(at / 60_000) * 60_000;
  };
  // Two passes settle the offset across a DST change.
  let guess = wall - offset(wall);
  guess = wall - offset(guess);
  return new Date(guess);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Instant → "YYYY-MM-DD HH:mm" wall clock in `tz` (device local without a valid zone). */
export function dateToWallInput(date: Date, tz?: string | null): string {
  const p = toWall(date, tz);
  return `${p.y}-${pad(p.mo)}-${pad(p.d)} ${pad(p.h)}:${pad(p.mi)}`;
}

/** Instant → "YYYY-MM-DD" wall date in `tz` (device local without a valid zone). */
export function dateToWallDay(date: Date, tz?: string | null): string {
  return dateToWallInput(date, tz).slice(0, 10);
}

/**
 * "YYYY-MM-DD[ HH:mm]" read as wall clock in `tz` (device local without a
 * valid zone) → the instant, or null when the text isn't a date.
 */
export function wallInputToDate(value: string | null | undefined, tz?: string | null): Date | null {
  const m = (value ?? "").trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?$/);
  if (!m) return null;
  const w: WallTime = { y: Number(m[1]), mo: Number(m[2]), d: Number(m[3]), h: Number(m[4] ?? 0), mi: Number(m[5] ?? 0) };
  if (w.mo < 1 || w.mo > 12 || w.d < 1 || w.d > 31 || w.h > 23 || w.mi > 59) return null;
  const d = fromWall(w, tz);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Days in a month (mo 1–12). */
export function daysInMonth(y: number, mo: number): number {
  return new Date(Date.UTC(y, mo, 0)).getUTCDate();
}

/** Sortable day key: 20261206. */
export function dayKey(y: number, mo: number, d: number): number {
  return y * 10_000 + mo * 100 + d;
}

/** Sortable minute key for a wall time. */
export function wallKey(w: WallTime): number {
  return dayKey(w.y, w.mo, w.d) * 10_000 + w.h * 100 + w.mi;
}
