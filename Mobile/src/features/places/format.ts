/**
 * Pure helpers for the directory: opening hours, "open now", map links,
 * report reasons and per-type fallbacks. Mirrors worldwecare.com/src/lib/places.ts
 * (parseHours, directionsUrl, mapUrl) and src/lib/place-report-kinds.ts.
 */
import { Linking, Platform } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { getT, msg, type Msg } from "@/lib/i18n";
import type { PlacesMoney as PM } from "@/types/api-types";

/** Sunday-first, like `Date.getDay()`. Translate with `t.msg()`. */
export const DAY_NAMES: readonly Msg[] = [
  msg("mobile.places.daySunday", "Sunday"),
  msg("mobile.places.dayMonday", "Monday"),
  msg("mobile.places.dayTuesday", "Tuesday"),
  msg("mobile.places.dayWednesday", "Wednesday"),
  msg("mobile.places.dayThursday", "Thursday"),
  msg("mobile.places.dayFriday", "Friday"),
  msg("mobile.places.daySaturday", "Saturday"),
];
export const DAY_SHORT: readonly Msg[] = [
  msg("mobile.places.daySunShort", "Sun"),
  msg("mobile.places.dayMonShort", "Mon"),
  msg("mobile.places.dayTueShort", "Tue"),
  msg("mobile.places.dayWedShort", "Wed"),
  msg("mobile.places.dayThuShort", "Thu"),
  msg("mobile.places.dayFriShort", "Fri"),
  msg("mobile.places.daySatShort", "Sat"),
];

/** Same order and words as the website (place-report-kinds.ts). */
export const PLACE_REPORT_KINDS: readonly { value: PM.PlaceReportKind; label: Msg; emoji: string }[] = [
  { value: "CLOSED_DOWN", label: msg("mobile.places.reportClosedDown", "It has closed down"), emoji: "🚪" },
  { value: "MOVED", label: msg("mobile.places.reportMoved", "It has moved"), emoji: "🚚" },
  { value: "WRONG_DETAILS", label: msg("mobile.places.reportWrongDetails", "The details are wrong"), emoji: "✏️" },
  { value: "DUPLICATE", label: msg("mobile.places.reportDuplicate", "It's listed twice"), emoji: "👯" },
  { value: "NOT_APPROPRIATE", label: msg("mobile.places.reportNotAppropriate", "It doesn't belong here"), emoji: "🚫" },
  { value: "OTHER", label: msg("mobile.places.reportOther", "Something else"), emoji: "💬" },
];

/**
 * Fixed type order + emoji, used before /api/public/place-types has loaded.
 * Labels and blurbs are the same English as the server's fixed list
 * (worldwecare.com/src/lib/places.ts), so the app translates them here.
 * `colour` is the same pin colour as the server's, so map pins and tiles are
 * already coloured by type before (or without) the API.
 */
export const PLACE_TYPES: readonly { value: PM.PlaceType; label: Msg; blurb: Msg; emoji: string; colour: string }[] = [
  { value: "RECOVERY_PROGRAM", label: msg("mobile.places.typeRecovery", "Recovery program"), blurb: msg("mobile.places.typeRecoveryBlurb", "Meetings, treatment and the people who run them."), emoji: "🌱", colour: "#10b981" },
  { value: "CLINIC", label: msg("mobile.places.typeClinic", "Clinic"), blurb: msg("mobile.places.typeClinicBlurb", "Walk-in care, prescriptions and testing."), emoji: "🏥", colour: "#ef4444" },
  { value: "COUNSELLING", label: msg("mobile.places.typeCounselling", "Counselling"), blurb: msg("mobile.places.typeCounsellingBlurb", "Talking therapy, one to one or in a group."), emoji: "🗣", colour: "#8b5cf6" },
  { value: "CHURCH", label: msg("mobile.places.typeChurch", "Church or faith group"), blurb: msg("mobile.places.typeChurchBlurb", "Congregations and the help they hand out."), emoji: "⛪", colour: "#6366f1" },
  { value: "FOOD_BANK", label: msg("mobile.places.typeFoodBank", "Food bank"), blurb: msg("mobile.places.typeFoodBankBlurb", "Parcels, pantries and hot meals."), emoji: "🥫", colour: "#f59e0b" },
  { value: "ANIMAL_SHELTER", label: msg("mobile.places.typeAnimalShelter", "Animal shelter"), blurb: msg("mobile.places.typeAnimalShelterBlurb", "Rescues, fosters and somewhere to volunteer."), emoji: "🐕", colour: "#14b8a6" },
  { value: "SHELTER", label: msg("mobile.places.typeShelter", "Shelter or housing"), blurb: msg("mobile.places.typeShelterBlurb", "A bed tonight, and help finding one for longer."), emoji: "🏠", colour: "#0ea5e9" },
  { value: "COMMUNITY_CENTRE", label: msg("mobile.places.typeCommunityCentre", "Community centre"), blurb: msg("mobile.places.typeCommunityCentreBlurb", "Halls, groups and noticeboards worth reading."), emoji: "🏛", colour: "#64748b" },
  { value: "DONATING_BUSINESS", label: msg("mobile.places.typeDonatingBusiness", "Donating business"), blurb: msg("mobile.places.typeDonatingBusinessBlurb", "Local shops putting something back."), emoji: "🛍", colour: "#22c55e" },
  { value: "ELDERLY_CARE", label: msg("mobile.places.typeElderlyCare", "Elderly care"), blurb: msg("mobile.places.typeElderlyCareBlurb", "Care homes, day centres and support for older people."), emoji: "🧓", colour: "#d97706" },
  { value: "OTHER", label: msg("mobile.places.typeOther", "Other"), blurb: msg("mobile.places.typeOtherBlurb", "Everything that doesn't fit the rest."), emoji: "📍", colour: "#94a3b8" },
];

export const isPlaceType = (v: string): v is PM.PlaceType => PLACE_TYPES.some((t) => t.value === v);

/**
 * Category slug → type. The website's slugs are written out, not derived from
 * the enum (worldwecare.com/src/lib/places.ts PLACE_TYPES.slug), so
 * uppercasing "food-banks" gives FOOD_BANKS, which is not a type. Keyed by the
 * site's slug plus the singular/plural and enum spellings a hand-typed or old
 * link might carry; looked up after lower-casing with "_"/spaces as "-".
 */
const PLACE_TYPE_SLUGS: Readonly<Record<string, PM.PlaceType>> = {
  "recovery-programs": "RECOVERY_PROGRAM", "recovery-program": "RECOVERY_PROGRAM", "recovery-programmes": "RECOVERY_PROGRAM", "recovery-programme": "RECOVERY_PROGRAM", recovery: "RECOVERY_PROGRAM",
  clinics: "CLINIC", clinic: "CLINIC",
  counselling: "COUNSELLING", counseling: "COUNSELLING",
  "faith-groups": "CHURCH", "faith-group": "CHURCH", churches: "CHURCH", church: "CHURCH", faith: "CHURCH",
  "food-banks": "FOOD_BANK", "food-bank": "FOOD_BANK", foodbanks: "FOOD_BANK", foodbank: "FOOD_BANK",
  "animal-shelters": "ANIMAL_SHELTER", "animal-shelter": "ANIMAL_SHELTER",
  shelters: "SHELTER", shelter: "SHELTER", housing: "SHELTER",
  "community-centres": "COMMUNITY_CENTRE", "community-centre": "COMMUNITY_CENTRE", "community-centers": "COMMUNITY_CENTRE", "community-center": "COMMUNITY_CENTRE",
  "donating-businesses": "DONATING_BUSINESS", "donating-business": "DONATING_BUSINESS",
  "elderly-care": "ELDERLY_CARE", elderly: "ELDERLY_CARE", "care-homes": "ELDERLY_CARE", "care-home": "ELDERLY_CARE",
  other: "OTHER",
};

/** `?category=` / `/places/category/<slug>` → a type, or null for anything else. */
export function placeTypeFromSlug(slug: string | null | undefined): PM.PlaceType | null {
  const key = (slug ?? "").trim().toLowerCase().replace(/[\s_]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  return key ? (PLACE_TYPE_SLUGS[key] ?? null) : null;
}

/**
 * Server colours are "#abc", "#aabbcc" or junk. Returns "#RRGGBB" (so alpha()
 * suffixes work) or the fallback.
 */
export function safeHex(c: string | null | undefined, fallback: string): string {
  if (!c) return fallback;
  const s = c.trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s;
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(s);
  return short ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}` : fallback;
}

/* ── hours ─────────────────────────────────────────────────── */

const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/** "9:05" / "09:05" → minutes since midnight, or null. */
export function toMinutes(t: string | undefined): number | null {
  const m = t ? TIME_RE.exec(t.trim()) : null;
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export const isValidTime = (t: string | undefined): boolean => toMinutes(t) !== null;

/** "9:05" → "09:05" for display. */
export function tidyTime(t: string | undefined): string {
  const m = toMinutes(t);
  return m === null ? (t ?? "") : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Defensive parse, like the web's parseHours: drops malformed rows, day must be 0..6. */
export function cleanHours(raw: readonly PM.PlaceOpeningHour[] | null | undefined): PM.PlaceOpeningHour[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((h) => Number.isInteger(h.day) && h.day >= 0 && h.day <= 6);
}

export type OpenState = { state: "open" | "closed" | "unknown"; label: string };

/** One day's row as text: "09:00–17:00", "Closed" (translated), or null when not listed. */
export function dayText(h: PM.PlaceOpeningHour | undefined): string | null {
  if (!h) return null;
  if (h.closed) return getT()("mobile.places.closed", "Closed");
  if (isValidTime(h.opens) && isValidTime(h.closes)) return `${tidyTime(h.opens)}–${tidyTime(h.closes)}`;
  return null;
}

/**
 * Open now? Uses the device clock (the API has no time zone for a place).
 * Handles rows that run past midnight (closes earlier than opens).
 */
export function openState(raw: readonly PM.PlaceOpeningHour[] | null | undefined, now: Date = new Date()): OpenState {
  const t = getT();
  const hours = cleanHours(raw);
  if (!hours.some((h) => h.closed || (isValidTime(h.opens) && isValidTime(h.closes)))) return { state: "unknown", label: t("mobile.places.hoursNotListed", "Hours not listed") };
  const day = now.getDay();
  const mins = now.getHours() * 60 + now.getMinutes();
  const span = (h: PM.PlaceOpeningHour | undefined) => {
    if (!h || h.closed) return null;
    const o = toMinutes(h.opens);
    const c = toMinutes(h.closes);
    return o === null || c === null ? null : { o, c };
  };

  // Last night's late session still running?
  const y = span(hours.find((h) => h.day === (day + 6) % 7));
  if (y && y.c < y.o && mins < y.c) return { state: "open", label: t("mobile.places.openUntil", "Open until {time}", { time: fmt(y.c) }) };

  const today = span(hours.find((h) => h.day === day));
  if (today) {
    const overnight = today.c < today.o;
    if (mins >= today.o && (overnight || mins < today.c)) return { state: "open", label: t("mobile.places.openUntil", "Open until {time}", { time: fmt(today.c) }) };
    if (mins < today.o) return { state: "closed", label: t("mobile.places.closedOpensAt", "Closed · opens {time}", { time: fmt(today.o) }) };
  }
  // Next opening in the coming week.
  for (let i = 1; i <= 7; i++) {
    const d = (day + i) % 7;
    const n = span(hours.find((h) => h.day === d));
    if (n) {
      const time = fmt(n.o);
      const short = DAY_SHORT[d];
      return {
        state: "closed",
        label:
          i === 1 || !short
            ? t("mobile.places.closedOpensTomorrow", "Closed · opens tomorrow {time}", { time })
            : t("mobile.places.closedOpensDay", "Closed · opens {day} {time}", { day: t.msg(short), time }),
      };
    }
  }
  return { state: "closed", label: t("mobile.places.closed", "Closed") };
}

function fmt(m: number): string {
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/* ── links out ─────────────────────────────────────────────── */

type Locatable = { latitude?: number | null; longitude?: number | null; addressLine?: string | null; city?: string | null; postcode?: string | null; name?: string };

const hasCoords = (p: Locatable): p is Locatable & { latitude: number; longitude: number } =>
  typeof p.latitude === "number" && typeof p.longitude === "number" && Number.isFinite(p.latitude) && Number.isFinite(p.longitude) && !(p.latitude === 0 && p.longitude === 0);

/** Has a usable map pin ((0,0) counts as "no coordinates", like the server). */
export const isMappable = <T extends { latitude: number | null; longitude: number | null }>(p: T): p is T & { latitude: number; longitude: number } => hasCoords(p);

/* ── map geometry ──────────────────────────────────────────── */

export interface Bounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

/**
 * The box around some points, padded by 15% (and at least `minSpanDeg`) so
 * pins don't sit on the edge. null for no points.
 */
export function boundsOf(points: readonly { lat: number; lng: number }[], minSpanDeg = 0.01): Bounds | null {
  if (!points.length) return null;
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  let [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const padLat = Math.max((maxLat - minLat) * 0.15, minSpanDeg / 2);
  const padLng = Math.max((maxLng - minLng) * 0.15, minSpanDeg / 2);
  minLat = Math.max(-85, minLat - padLat);
  maxLat = Math.min(85, maxLat + padLat);
  minLng = Math.max(-180, minLng - padLng);
  maxLng = Math.min(180, maxLng + padLng);
  return { minLat, maxLat, minLng, maxLng };
}

/** react-native-maps style region (centre + deltas) for a box. */
export function regionOf(b: Bounds) {
  return { latitude: (b.minLat + b.maxLat) / 2, longitude: (b.minLng + b.maxLng) / 2, latitudeDelta: b.maxLat - b.minLat, longitudeDelta: b.maxLng - b.minLng };
}

/** OpenStreetMap's embeddable map (web), framed on a box with an optional marker. */
export function osmEmbedUrl(b: Bounds, marker?: { lat: number; lng: number } | null): string {
  const f = (n: number) => n.toFixed(5);
  const bbox = [f(b.minLng), f(b.minLat), f(b.maxLng), f(b.maxLat)].join(",");
  return `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik${marker ? `&marker=${encodeURIComponent(`${f(marker.lat)},${f(marker.lng)}`)}` : ""}`;
}

export const addressOf = (p: Locatable) => [p.addressLine, p.city, p.postcode].filter((x): x is string => !!x && !!x.trim()).join(", ");

/** The website's OpenStreetMap directions link (route to coordinates, else a search). */
export function directionsUrl(p: Locatable): string | null {
  if (hasCoords(p)) return `https://www.openstreetmap.org/directions?to=${encodeURIComponent(`${p.latitude},${p.longitude}`)}`;
  const address = addressOf(p);
  return address ? `https://www.openstreetmap.org/search?query=${encodeURIComponent(address)}` : null;
}

/** The website's OpenStreetMap "place on the map" link. */
export function mapUrl(lat: number, lng: number, zoom = 17): string {
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=${zoom}/${lat}/${lng}`;
}

/** Native maps app: Apple Maps on iOS, Google Maps elsewhere. */
function nativeUrl(p: Locatable, route: boolean): string | null {
  const target = hasCoords(p) ? `${p.latitude},${p.longitude}` : addressOf(p);
  if (!target) return null;
  const q = encodeURIComponent(target);
  if (Platform.OS === "ios") {
    if (route) return `http://maps.apple.com/?daddr=${q}`;
    return hasCoords(p) ? `http://maps.apple.com/?ll=${q}&q=${encodeURIComponent(p.name ?? target)}` : `http://maps.apple.com/?address=${q}`;
  }
  // Android: geo: lets the member pick any installed maps app for "show".
  if (Platform.OS === "android" && !route) {
    return hasCoords(p) ? `geo:${p.latitude},${p.longitude}?q=${p.latitude},${p.longitude}(${encodeURIComponent(p.name ?? "Place")})` : `geo:0,0?q=${q}`;
  }
  return route ? `https://www.google.com/maps/dir/?api=1&destination=${q}` : `https://www.google.com/maps/search/?api=1&query=${q}`;
}

export const canLocate = (p: Locatable) => hasCoords(p) || !!addressOf(p);

async function openOut(primary: string | null, fallback: string | null) {
  const url = Platform.OS === "web" ? (fallback ?? primary) : (primary ?? fallback);
  if (!url) return;
  try {
    await Linking.openURL(url);
  } catch {
    if (fallback) await WebBrowser.openBrowserAsync(fallback).catch(() => undefined);
  }
}

/** Directions in the phone's maps app (OpenStreetMap on the web, like the site). */
export const openDirections = (p: Locatable) => openOut(nativeUrl(p, true), directionsUrl(p));

/** Show the place (no routing). */
export const openInMaps = (p: Locatable) => openOut(nativeUrl(p, false), hasCoords(p) ? mapUrl(p.latitude, p.longitude) : directionsUrl(p));

/** A map centred on a set of results, zoomed to roughly fit them. */
export function openResultsMap(places: readonly Locatable[]) {
  const pts = places.filter(hasCoords);
  if (!pts.length) return;
  const lats = pts.map((p) => p.latitude);
  const lngs = pts.map((p) => p.longitude);
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const lat = Number(((minLat + maxLat) / 2).toFixed(5));
  const lng = Number(((minLng + maxLng) / 2).toFixed(5));
  const spread = Math.max(maxLat - minLat, maxLng - minLng, 0.005);
  const zoom = Math.max(3, Math.min(16, Math.round(Math.log2(360 / spread)) - 1));
  const osm = `https://www.openstreetmap.org/#map=${zoom}/${lat}/${lng}`;
  const native = Platform.OS === "ios" ? `http://maps.apple.com/?ll=${lat},${lng}&z=${zoom}` : `https://www.google.com/maps/@${lat},${lng},${zoom}z`;
  void openOut(native, osm);
}

export const openPhone = (phone: string) => void Linking.openURL(`tel:${phone.replace(/[^\d+]/g, "")}`).catch(() => undefined);
export const openEmail = (email: string) => void Linking.openURL(`mailto:${email.trim()}`).catch(() => undefined);
export function openWebsite(url: string) {
  const u = url.trim();
  if (/^https?:\/\//i.test(u)) void WebBrowser.openBrowserAsync(u).catch(() => undefined);
}

/** "1.8 km" / "350 m", with the number in the app language. */
export function distanceText(km: number | null | undefined): string | null {
  if (km === null || km === undefined || !Number.isFinite(km)) return null;
  const t = getT();
  if (km < 1) return t("mobile.places.distanceM", "{n} m", { n: t.number(Math.max(10, Math.round((km * 1000) / 10) * 10)) });
  return t("mobile.places.distanceKm", "{n} km", { n: km < 10 ? t.number(km, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : t.number(Math.round(km)) });
}

/**
 * A country's name in the app language (`Intl.DisplayNames` on the ISO code),
 * falling back to the API's English `name` — like `countryLabel()` in the
 * web's src/lib/country-name.ts. English keeps the server's spelling.
 */
export function countryLabel(c: { code?: string | null; name: string }, locale: string): string {
  if (!c.code || /^en\b/i.test(locale)) return c.name;
  try {
    if (typeof Intl.DisplayNames !== "function") return c.name;
    return new Intl.DisplayNames([locale], { type: "region" }).of(c.code.toUpperCase()) || c.name;
  } catch {
    return c.name;
  }
}

/* ── short hours summary ("Mon–Fri 09:00–19:00", "Sat 09:00–13:00 · Sun closed") ── */

/**
 * The week as a few short lines, Monday first: days with the same hours are
 * grouped into ranges. Days without a row are left out. Empty when no hours
 * are listed.
 */
export function hoursSummary(raw: readonly PM.PlaceOpeningHour[] | null | undefined): string[] {
  const t = getT();
  const rows = cleanHours(raw);
  if (!rows.length) return [];
  const order = [1, 2, 3, 4, 5, 6, 0];
  const textFor = (day: number) => {
    const h = rows.find((r) => r.day === day);
    if (!h) return null;
    if (h.closed) return t("mobile.places.closedLower", "closed");
    return isValidTime(h.opens) && isValidTime(h.closes) ? `${tidyTime(h.opens)}–${tidyTime(h.closes)}` : null;
  };
  const short = (day: number) => {
    const m = DAY_SHORT[day];
    return m ? t.msg(m) : "";
  };
  const groups: { from: number; to: number; text: string }[] = [];
  for (const day of order) {
    const text = textFor(day);
    if (!text) continue;
    const last = groups[groups.length - 1];
    if (last && last.text === text && order.indexOf(day) === order.indexOf(last.to) + 1) last.to = day;
    else groups.push({ from: day, to: day, text });
  }
  return groups.map((g) => `${g.from === g.to ? short(g.from) : `${short(g.from)}–${short(g.to)}`} ${g.text}`);
}
