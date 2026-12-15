/**
 * Times for Education. The API sends UTC ISO strings; classes are shown in
 * the device's time zone, and course pages also note the teacher's zone
 * (`item.timezone`) so "7pm in Lisbon" reads the same for everyone.
 */
import type { TFunction } from "@/lib/i18n";
import { isValidTimeZone } from "@/ui";

/** The device's IANA zone ("Europe/London"), or "UTC". */
export const deviceTimeZone: string = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
})();

/** "Europe/Lisbon" → "Lisbon"; "America/Argentina/Buenos_Aires" → "Buenos Aires". */
export function zoneCity(tz: string): string {
  return (tz.split("/").pop() ?? tz).replace(/_/g, " ");
}

/** "Europe/Lisbon" → "Europe/Lisbon (GMT+1)" for pickers. */
export function zoneWithOffset(tz: string, at: Date = new Date()): string {
  try {
    const name = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "shortOffset" })
      .formatToParts(at)
      .find((p) => p.type === "timeZoneName")?.value;
    return name ? `${tz.replace(/_/g, " ")} (${name})` : tz.replace(/_/g, " ");
  } catch {
    return tz.replace(/_/g, " ");
  }
}

/** True when the teacher's zone shows a different clock from the device right now. */
export function differentZone(tz: string | null | undefined): tz is string {
  if (!isValidTimeZone(tz) || tz === deviceTimeZone) return false;
  try {
    const at = new Date();
    const f = (zone: string) => new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at);
    return f(tz) !== f(deviceTimeZone);
  } catch {
    return false;
  }
}

/** Intl in the app language (device language when the engine doesn't know it). */
function fmt(t: TFunction, value: string | Date, opts: Intl.DateTimeFormatOptions): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return new Intl.DateTimeFormat(t.locale, opts).format(d);
  } catch {
    try {
      return new Intl.DateTimeFormat(undefined, opts).format(d);
    } catch {
      return d.toISOString();
    }
  }
}

/** "19:00" / "7:00 PM" in the device zone, or in `tz`. */
export function clock(t: TFunction, iso: string, tz?: string): string {
  // No-break spaces: "8:55 PM" never splits into "8:55" and "PM" across two lines.
  return fmt(t, iso, { hour: "numeric", minute: "2-digit", ...(tz && isValidTimeZone(tz) ? { timeZone: tz } : {}) }).replace(/ /g, "\u00a0");
}

/** "Tue 16 Dec" in the device zone (the year only when it isn't this year). */
export function dayLabel(t: TFunction, iso: string): string {
  const d = new Date(iso);
  const thisYear = d.getFullYear() === new Date().getFullYear();
  return fmt(t, d, { weekday: "short", day: "numeric", month: "short", ...(thisYear ? {} : { year: "numeric" }) });
}

/** "Tue 16 Dec · 19:00" in the device zone. */
export function classDay(t: TFunction, iso: string): string {
  return `${dayLabel(t, iso)} · ${clock(t, iso)}`;
}

/** "Tue 16 Dec · 19:00 – 20:30" in the device zone. */
export function classWhen(t: TFunction, startsAt: string, endsAt: string): string {
  return `${classDay(t, startsAt)} – ${clock(t, endsAt)}`;
}

/** "1 h 30 min", "45 min". */
export function durationLabel(t: TFunction, minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return t("mobile.edu.durationMin", "{m}\u00A0min", { m: t.number(m) });
  if (!m) return t("mobile.edu.durationHours", "{h}\u00A0h", { h: t.number(h) });
  return t("mobile.edu.durationHoursMin", "{h}\u00A0h {m}\u00A0min", { h: t.number(h), m: t.number(m) });
}

/** A few common zones for engines without `Intl.supportedValuesOf`. */
const FALLBACK_ZONES = [
  "UTC",
  "Africa/Cairo",
  "Africa/Johannesburg",
  "Africa/Lagos",
  "Africa/Nairobi",
  "America/Argentina/Buenos_Aires",
  "America/Bogota",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Mexico_City",
  "America/New_York",
  "America/Sao_Paulo",
  "America/Toronto",
  "Asia/Bangkok",
  "Asia/Dhaka",
  "Asia/Dubai",
  "Asia/Hong_Kong",
  "Asia/Jakarta",
  "Asia/Karachi",
  "Asia/Kolkata",
  "Asia/Manila",
  "Asia/Seoul",
  "Asia/Shanghai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Melbourne",
  "Australia/Sydney",
  "Europe/Berlin",
  "Europe/Istanbul",
  "Europe/Lisbon",
  "Europe/London",
  "Europe/Madrid",
  "Europe/Moscow",
  "Europe/Paris",
  "Europe/Rome",
  "Pacific/Auckland",
];

let zonesCache: string[] | null = null;

/** Every IANA zone the engine knows (or the short fallback list), with the device's zone included. */
export function timeZones(): string[] {
  if (zonesCache) return zonesCache;
  let list: string[] = [];
  try {
    const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf;
    if (typeof supported === "function") list = supported("timeZone");
  } catch {
    list = [];
  }
  if (!list.length) list = FALLBACK_ZONES.filter((z) => isValidTimeZone(z));
  const set = new Set(list);
  if (!set.has("UTC")) set.add("UTC");
  if (isValidTimeZone(deviceTimeZone)) set.add(deviceTimeZone);
  zonesCache = [...set].sort();
  return zonesCache;
}

/**
 * A course's price: "Free" for 0, otherwise "$25" / "$12.50" / "€25" in the
 * app language (`currency` is lower case from the API, e.g. "usd").
 */
export function coursePrice(t: TFunction, priceCents: number, currency: string): string {
  if (!priceCents || priceCents <= 0) return t("mobile.edu.pay.free", "Free");
  const value = Math.trunc(priceCents) / 100;
  const digits = priceCents % 100 === 0 ? 0 : 2;
  const opts: Intl.NumberFormatOptions = { style: "currency", currency: (currency || "usd").toUpperCase(), minimumFractionDigits: digits, maximumFractionDigits: digits };
  try {
    return new Intl.NumberFormat(t.locale, opts).format(value);
  } catch {
    try {
      return new Intl.NumberFormat(undefined, opts).format(value);
    } catch {
      return `${value.toFixed(digits)} ${(currency || "usd").toUpperCase()}`;
    }
  }
}

/** Website path of a course (paid places are bought there, question 1.7). */
export const courseWebPath = (slug: string) => `/education/courses/${encodeURIComponent(slug)}`;
