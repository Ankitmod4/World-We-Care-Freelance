/**
 * Every page draws the Midnight / Pearl background (soft glows, see
 * ui/PageBackground) behind neutral glass cards. The area per route is kept
 * so pages can still be told apart; it no longer changes colours.
 */
import { createContext, useContext } from "react";
import { palettes, type AreaName, type ColorScheme, type ThemeColors } from "./tokens";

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
  cavalry: "live",
  chatrooms: "chat",
  donate: "money",
  education: "library",
  events: "events",
  gratitude: "gratitude",
  groups: "groups",
  confessions: "journal",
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
  support: "profile",
  settings: "settings",
  "settings/appearance": "journal",
  "settings/blocked": "social",
  "settings/danger": "danger",
  "settings/digest": "notifications",
  "settings/email": "profile",
  "settings/language": "search",
  "settings/password": "profile",
  "settings/preferences": "social",
  "settings/verification": "profile",
  "town-heroes": "heroes",
  u: "social",
  // Staff console
  admin: "admin",
  "admin/activity": "admin",
  "admin/articles": "journal",
  "admin/audit-log": "admin",
  "admin/banned-words": "settings",
  "admin/campaigns": "campaigns",
  "admin/cavalry": "admin",
  "admin/chat": "search",
  "admin/comment-reports": "danger",
  "admin/donations": "campaigns",
  "admin/education": "admin",
  "admin/email-logs": "notifications",
  "admin/email-templates": "notifications",
  "admin/events": "events",
  "admin/finance": "admin",
  "admin/geography": "search",
  "admin/gratitude": "notifications",
  "admin/confessions": "admin",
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
  "admin/verifications": "admin",
  "admin/roles": "admin",
  "admin/settings": "settings",
  "admin/support": "admin",
  "admin/announcements": "admin",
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

/** Pages that keep one look whatever theme the member picked, by route name. */
const ROUTE_SCHEMES: Readonly<Record<string, ColorScheme>> = {
  "money/index": "light",
};

/** The look a page always has, or null when it follows the member's theme. */
export const pageScheme = (route: string): ColorScheme | null => ROUTE_SCHEMES[route] ?? null;

/** Set around a page with a fixed look: everything inside uses it instead of the member's theme. */
export const SchemeContext = createContext<ColorScheme | null>(null);

/** `amount` (0–1) of `color` mixed into `base`, both #RRGGBB. */
export function mix(base: string, color: string, amount: number): string {
  const [a, b] = [parseInt(base.slice(1), 16), parseInt(color.slice(1), 16)];
  const ch = (shift: number) => {
    const [x, y] = [(a >> shift) & 255, (b >> shift) & 255];
    return Math.round(x + (y - x) * amount).toString(16).padStart(2, "0");
  };
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

/** The theme's colours for a page. The redesign keeps every page on the same palette. */
export function pagePalette(area: AreaName, scheme: ColorScheme): ThemeColors {
  void area;
  return palettes[scheme];
}
