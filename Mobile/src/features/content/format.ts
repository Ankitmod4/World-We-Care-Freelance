/** Date helpers for events/petitions/campaigns. Events render in their own time zone. Dates use the app language (i18n). */
import { getT } from "@/lib/i18n";

/** The app language for Intl (falls back to the device locale if the tag is unknown). */
function appLocale(): string | undefined {
  const l = getT().locale;
  try {
    new Intl.DateTimeFormat(l);
    return l;
  } catch {
    return undefined;
  }
}

function safeZone(tz: string | null | undefined): string | undefined {
  if (!tz) return undefined;
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return tz;
  } catch {
    return undefined;
  }
}

/** "Sat 14 Dec · 18:30" in the event's zone. */
export function eventWhen(startsAt: string, timezone?: string | null, endsAt?: string | null): string {
  const timeZone = safeZone(timezone);
  const s = new Date(startsAt);
  const day = new Intl.DateTimeFormat(appLocale(), { weekday: "short", day: "numeric", month: "short", timeZone }).format(s);
  const time = new Intl.DateTimeFormat(appLocale(), { hour: "2-digit", minute: "2-digit", timeZone }).format(s);
  if (!endsAt) return `${day} · ${time}`;
  const e = new Date(endsAt);
  const endDay = new Intl.DateTimeFormat(appLocale(), { weekday: "short", day: "numeric", month: "short", timeZone }).format(e);
  const endTime = new Intl.DateTimeFormat(appLocale(), { hour: "2-digit", minute: "2-digit", timeZone }).format(e);
  return endDay === day ? `${day} · ${time}–${endTime}` : `${day} ${time} → ${endDay} ${endTime}`;
}

/** Big calendar badge parts: { month: "DEC", day: "14" }. */
export function dateBadge(iso: string, timezone?: string | null): { month: string; day: string } {
  const timeZone = safeZone(timezone);
  const d = new Date(iso);
  return {
    month: new Intl.DateTimeFormat(appLocale(), { month: "short", timeZone }).format(d).toUpperCase(),
    day: new Intl.DateTimeFormat(appLocale(), { day: "numeric", timeZone }).format(d),
  };
}

/** "Mon, 14 Dec 2026" — plain local date. */
export function longDate(iso: string): string {
  return new Intl.DateTimeFormat(appLocale(), { weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
}

/** Days left until `iso` (0 = today / passed). */
export function daysLeft(iso: string | null | undefined): number | null {
  if (!iso) return null;
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));
}

/** Compact number: 1.2k, 3.4M. */
export function compact(n: number): string {
  // Short form ("1.2k", "3M") in the app language; Intl picks the right suffix per locale.
  return getT().number(n, { notation: "compact", maximumFractionDigits: n < 10_000 ? 1 : 0 });
}

/** "2:04" from seconds. */
export function duration(sec: number | null | undefined): string | null {
  if (!sec || sec < 0) return null;
  return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
}
