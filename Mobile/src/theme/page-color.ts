/**
 * Coloured pages: the page's own colours fill the whole background, softly.
 * On top of it colour has a job: solid for the page's main action, a soft tint
 * for what's selected (`useSoftLook`), and icons. Cards and text stay neutral.
 *
 * To go back to plain backgrounds, set `COLORED_PAGES` to false.
 */
import { createContext, useContext } from "react";
import { areas, palettes, shade, type AreaName, type ColorScheme, type ThemeColors } from "./tokens";

const COLORED_PAGES: boolean = true;

/** Area per screen, by route name ("events/mine") or just its first part ("events"). Staff screens start with "admin/". */
const ROUTE_AREAS: Readonly<Record<string, AreaName>> = {
  // Tabs
  index: "feed",
  discover: "discover",
  messages: "messages",
  notifications: "notifications",
  profile: "profile",
  // Member screens
  articles: "articles",
  campaigns: "campaigns",
  chatrooms: "chat",
  donate: "money",
  events: "events",
  gratitude: "gratitude",
  journal: "journal",
  library: "library",
  live: "live",
  members: "social",
  menu: "feed",
  money: "money",
  petitions: "petitions",
  places: "places",
  post: "feed",
  "profile-edit": "profile",
  progress: "progress",
  saved: "saved",
  search: "search",
  submissions: "profile",
  settings: "settings",
  "settings/appearance": "journal",
  "settings/blocked": "social",
  "settings/danger": "danger",
  "settings/digest": "notifications",
  "settings/email": "profile",
  "settings/language": "search",
  "settings/password": "profile",
  "settings/preferences": "social",
  "town-heroes": "heroes",
  u: "social",
  // Staff console
  admin: "admin",
  "admin/articles": "journal",
  "admin/banned-words": "settings",
  "admin/campaigns": "campaigns",
  "admin/chat": "search",
  "admin/comment-reports": "danger",
  "admin/donations": "campaigns",
  "admin/email-logs": "notifications",
  "admin/email-templates": "notifications",
  "admin/events": "events",
  "admin/geography": "search",
  "admin/gratitude": "notifications",
  "admin/heroes": "social",
  "admin/library": "saved",
  "admin/live": "live",
  "admin/media": "saved",
  "admin/payments": "progress",
  "admin/payouts": "progress",
  "admin/petitions": "petitions",
  "admin/places": "places",
  "admin/places/reports": "danger",
  "admin/posts": "profile",
  "admin/reflections": "journal",
  "admin/reports": "danger",
  "admin/settings": "settings",
  "admin/translations": "search",
  "admin/users": "social",
};

/** The colours a screen's background uses, or null for a plain background. */
export function pageArea(route: string): AreaName | null {
  if (!COLORED_PAGES) return null;
  const parts = route.split("/");
  const staff = parts[0] === "admin";
  return ROUTE_AREAS[route] ?? ROUTE_AREAS[parts.slice(0, staff ? 2 : 1).join("/")] ?? (staff ? "admin" : "feed");
}

/** The area whose colours fill this page, or null on a plain page. */
export const PageColorContext = createContext<AreaName | null>(null);
export const usePageColor = () => useContext(PageColorContext);

/** `amount` (0–1) of `color` mixed into `base`, both #RRGGBB. */
export function mix(base: string, color: string, amount: number): string {
  const [a, b] = [parseInt(base.slice(1), 16), parseInt(color.slice(1), 16)];
  const ch = (shift: number) => {
    const [x, y] = [(a >> shift) & 255, (b >> shift) & 255];
    return Math.round(x + (y - x) * amount).toString(16).padStart(2, "0");
  };
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

const cache = new Map<string, ThemeColors>();

/** The theme's colours with surfaces and borders tinted for a coloured page. */
export function pagePalette(area: AreaName, scheme: ColorScheme): ThemeColors {
  const key = `${area}.${scheme}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const base = palettes[scheme];
  const { color } = areas[area];
  const dark = scheme === "dark";
  // Dark pages stay neutral: tinting every surface, border and text with the
  // page's colour made whole screens one colour (client, Dec 2026).
  if (dark) return base;
  const surface = dark ? mix(base.surface, color, 0.035) : base.surface;
  const well = dark ? shade(surface, -0.055) : mix(base.surface, color, 0.02);
  const ground = mix(base.ground, color, dark ? 0.05 : 0.03);
  const made: ThemeColors = {
    ...base,
    surface,
    surfaceMuted: well,
    surfaceAlt: well,
    surfaceHover: dark ? shade(surface, -0.1) : mix(base.surface, color, 0.05),
    border: dark ? shade(surface, -0.06) : shade(base.surface, 0.1),
    borderSoft: dark ? shade(surface, -0.05) : shade(base.surface, 0.06),
    borderStrong: dark ? shade(surface, -0.18) : shade(base.surface, 0.22),
    ground,
    bg: ground,
    textMuted: dark ? base.textMuted : "#51607a",
    textSubtle: dark ? base.textSubtle : "#64748b",
  };
  cache.set(key, made);
  return made;
}
