import type { Href } from "expo-router";
import { msg, type Msg } from "@/lib/i18n";
import type { NavIconName } from "@/ui";

export interface Destination {
  href: Href & string;
  title: Msg;
  hint: Msg;
  icon: NavIconName;
  /** Identity colour, the same as on the website's menu (not a theme token, on purpose). */
  tint: string;
}

/** Same places, order and colours as the website's menu (mobile-menu.tsx). */
export const DESTINATIONS: readonly Destination[] = [
  { href: "/", title: msg("mobile.menu.home", "Home"), hint: msg("mobile.menu.homeHint", "The feed"), icon: "home", tint: "#6366F1" },
  { href: "/chatrooms", title: msg("mobile.menu.chatrooms", "Chatrooms"), hint: msg("mobile.menu.chatroomsHint", "Talk to people"), icon: "chat", tint: "#0EA5E9" },
  { href: "/places", title: msg("mobile.menu.places", "Places"), hint: msg("mobile.menu.placesHint", "Map & directory"), icon: "pin", tint: "#10B981" },
  { href: "/events", title: msg("mobile.menu.events", "Events"), hint: msg("mobile.menu.eventsHint", "What's on"), icon: "calendar", tint: "#E0900B" },
  { href: "/campaigns", title: msg("mobile.menu.campaigns", "Campaigns"), hint: msg("mobile.menu.campaignsHint", "Awareness"), icon: "megaphone", tint: "#F97316" },
  { href: "/petitions", title: msg("mobile.menu.petitions", "Petitions"), hint: msg("mobile.menu.petitionsHint", "Ask for change"), icon: "petition", tint: "#8B5CF6" },
  { href: "/articles", title: msg("mobile.menu.articles", "Articles"), hint: msg("mobile.menu.articlesHint", "Read"), icon: "article", tint: "#3B82F6" },
  { href: "/library", title: msg("mobile.menu.library", "Library"), hint: msg("mobile.menu.libraryHint", "Clips"), icon: "clip", tint: "#D946EF" },
  { href: "/live", title: msg("mobile.menu.live", "Live"), hint: msg("mobile.menu.liveHint", "On right now"), icon: "live", tint: "#EF4444" },
  { href: "/town-heroes", title: msg("mobile.menu.townHeroes", "Town Heroes"), hint: msg("mobile.menu.townHeroesHint", "Local people"), icon: "star", tint: "#F59E0B" },
  { href: "/gratitude", title: msg("mobile.menu.gratitude", "Gratitude"), hint: msg("mobile.menu.gratitudeHint", "Thank someone"), icon: "heart", tint: "#EC4899" },
  { href: "/journal", title: msg("mobile.menu.journal", "Journal"), hint: msg("mobile.menu.journalHint", "Private"), icon: "journal", tint: "#0891B2" },
  { href: "/progress", title: msg("mobile.menu.progress", "Progress"), hint: msg("mobile.menu.progressHint", "Streaks & badges"), icon: "spark", tint: "#F59E0B" },
  { href: "/saved", title: msg("mobile.menu.saved", "Saved"), hint: msg("mobile.menu.savedHint", "Bookmarks"), icon: "bookmark", tint: "#14B8A6" },
];

/** Screens of the signed-in stack that carry the top bar: the tabs and every menu destination. */
const TOP_BAR_ROUTES: ReadonlySet<string> = new Set([
  "(tabs)",
  "chatrooms/index",
  "places/index",
  "events/index",
  "campaigns/index",
  "petitions/index",
  "articles/index",
  "library/index",
  "live/index",
  "town-heroes/index",
  "gratitude/index",
  "journal/index",
  "progress/index",
  "saved",
]);

export const hasTopBar = (routeName: string) => TOP_BAR_ROUTES.has(routeName);
