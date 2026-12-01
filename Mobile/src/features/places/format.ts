/**
 * Pure helpers for the directory: opening hours, "open now", map links,
 * report reasons and per-type fallbacks. Mirrors worldwecare.com/src/lib/places.ts
 * (parseHours, directionsUrl, mapUrl) and src/lib/place-report-kinds.ts.
 */
import { Linking, Platform } from "react-native";
import * as WebBrowser from "expo-web-browser";
import type { PlacesMoney as PM } from "@/types/api-types";

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** Same order and words as the website (place-report-kinds.ts). */
export const PLACE_REPORT_KINDS: readonly { value: PM.PlaceReportKind; label: string; emoji: string }[] = [
  { value: "CLOSED_DOWN", label: "It has closed down", emoji: "🚪" },
  { value: "MOVED", label: "It has moved", emoji: "🚚" },
  { value: "WRONG_DETAILS", label: "The details are wrong", emoji: "✏️" },
  { value: "DUPLICATE", label: "It's listed twice", emoji: "👯" },
  { value: "NOT_APPROPRIATE", label: "It doesn't belong here", emoji: "🚫" },
  { value: "OTHER", label: "Something else", emoji: "💬" },
];

/** Fixed type order + emoji, used before /api/public/place-types has loaded. */
export const PLACE_TYPES: readonly { value: PM.PlaceType; label: string; emoji: string }[] = [
  { value: "RECOVERY_PROGRAM", label: "Recovery program", emoji: "🌱" },
  { value: "CLINIC", label: "Clinic", emoji: "🏥" },
  { value: "COUNSELLING", label: "Counselling", emoji: "🗣" },
  { value: "CHURCH", label: "Church or faith group", emoji: "⛪" },
  { value: "FOOD_BANK", label: "Food bank", emoji: "🥫" },
  { value: "ANIMAL_SHELTER", label: "Animal shelter", emoji: "🐕" },
  { value: "SHELTER", label: "Shelter or housing", emoji: "🏠" },
  { value: "COMMUNITY_CENTRE", label: "Community centre", emoji: "🏛" },
  { value: "DONATING_BUSINESS", label: "Donating business", emoji: "🛍" },
  { value: "OTHER", label: "Other", emoji: "📍" },
];

export const isPlaceType = (v: string): v is PM.PlaceType => PLACE_TYPES.some((t) => t.value === v);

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

/** One day's row as text: "09:00–17:00", "Closed", or null when not listed. */
export function dayText(h: PM.PlaceOpeningHour | undefined): string | null {
  if (!h) return null;
  if (h.closed) return "Closed";
  if (isValidTime(h.opens) && isValidTime(h.closes)) return `${tidyTime(h.opens)}–${tidyTime(h.closes)}`;
  return null;
}

/**
 * Open now? Uses the device clock (the API has no time zone for a place).
 * Handles rows that run past midnight (closes earlier than opens).
 */
export function openState(raw: readonly PM.PlaceOpeningHour[] | null | undefined, now: Date = new Date()): OpenState {
  const hours = cleanHours(raw);
  if (!hours.some((h) => h.closed || (isValidTime(h.opens) && isValidTime(h.closes)))) return { state: "unknown", label: "Hours not listed" };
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
  if (y && y.c < y.o && mins < y.c) return { state: "open", label: `Open until ${fmt(y.c)}` };

  const t = span(hours.find((h) => h.day === day));
  if (t) {
    const overnight = t.c < t.o;
    if (mins >= t.o && (overnight || mins < t.c)) return { state: "open", label: `Open until ${fmt(t.c)}` };
    if (mins < t.o) return { state: "closed", label: `Closed · opens ${fmt(t.o)}` };
  }
  // Next opening in the coming week.
  for (let i = 1; i <= 7; i++) {
    const d = (day + i) % 7;
    const n = span(hours.find((h) => h.day === d));
    if (n) return { state: "closed", label: `Closed · opens ${i === 1 ? "tomorrow" : DAY_SHORT[d]} ${fmt(n.o)}` };
  }
  return { state: "closed", label: "Closed" };
}

function fmt(m: number): string {
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/* ── links out ─────────────────────────────────────────────── */

type Locatable = { latitude?: number | null; longitude?: number | null; addressLine?: string | null; city?: string | null; postcode?: string | null; name?: string };

const hasCoords = (p: Locatable): p is Locatable & { latitude: number; longitude: number } =>
  typeof p.latitude === "number" && typeof p.longitude === "number" && !(p.latitude === 0 && p.longitude === 0);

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

/** "1.8 km" / "350 m". */
export function distanceText(km: number | null | undefined): string | null {
  if (km === null || km === undefined || !Number.isFinite(km)) return null;
  return km < 1 ? `${Math.max(10, Math.round((km * 1000) / 10) * 10)} m` : `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}
