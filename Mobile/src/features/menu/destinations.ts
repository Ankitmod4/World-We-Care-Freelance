import type { Href } from "expo-router";
import { msg, type Msg } from "@/lib/i18n";
import type { IconName } from "@/ui";

export interface Destination {
  href: Href & string;
  title: Msg;
  hint: Msg;
  /** Gold line icon on the Discover / menu tiles. */
  icon: IconName;
  /**
   * When the design's icon has no `IconName` (gift, notebook, sprout), an emoji
   * whose themed drawing is that icon; draw it with `Emoji` instead of `icon`.
   */
  glyph?: string;
  /** Kept for older call sites (themed `Emoji`); tiles use `icon`. */
  emoji: string;
  /** Kept for older call sites; the redesign draws every tile in gold. */
  tint: string;
}

/** Every place in the app, in the website menu's order (mobile-menu.tsx). */
export const DESTINATIONS: readonly Destination[] = [
  { href: "/", title: msg("mobile.menu.home", "Home"), hint: msg("mobile.menu.homeHint", "The feed"), icon: "home", emoji: "🏠", tint: "#6366F1" },
  { href: "/chatrooms", title: msg("mobile.menu.chatrooms", "Chat rooms"), hint: msg("mobile.menu.chatroomsHint", "Talk to people"), icon: "forum", emoji: "💬", tint: "#0EA5E9" },
  { href: "/groups", title: msg("mobile.menu.groups", "Groups"), hint: msg("mobile.menu.groupsHint", "Causes together"), icon: "groups", emoji: "👥", tint: "#22C55E" },
  { href: "/places", title: msg("mobile.menu.places", "Places"), hint: msg("mobile.menu.placesHint", "Map & directory"), icon: "place", emoji: "📍", tint: "#10B981" },
  { href: "/events", title: msg("mobile.menu.events", "Events"), hint: msg("mobile.menu.eventsHint", "What's on"), icon: "calendar-today", emoji: "📅", tint: "#E0900B" },
  { href: "/campaigns", title: msg("mobile.menu.campaigns", "Campaigns"), hint: msg("mobile.menu.campaignsHint", "Awareness"), icon: "campaign", glyph: "💝", emoji: "📣", tint: "#F97316" },
  { href: "/petitions", title: msg("mobile.menu.petitions", "Petitions"), hint: msg("mobile.menu.petitionsHint", "Ask for change"), icon: "favorite-border", emoji: "📜", tint: "#8B5CF6" },
  { href: "/articles", title: msg("mobile.menu.magazine", "Magazine"), hint: msg("mobile.menu.articlesHint", "Read"), icon: "article", emoji: "📰", tint: "#3B82F6" },
  { href: "/library", title: msg("mobile.menu.video", "Video"), hint: msg("mobile.menu.libraryHint", "Clips"), icon: "smart-display", emoji: "🎬", tint: "#D946EF" },
  { href: "/live", title: msg("mobile.menu.live", "Live"), hint: msg("mobile.menu.liveHint", "On right now"), icon: "videocam", emoji: "📡", tint: "#EF4444" },
  { href: "/cavalry", title: msg("mobile.cavalry.menuTitle", "Cavalry"), hint: msg("mobile.cavalry.menuHint", "Rescue & first responders"), icon: "verified-user", emoji: "🛡️", tint: "#DC2626" },
  { href: "/education", title: msg("mobile.edu.menuTitle", "Education"), hint: msg("mobile.edu.menuHint", "Free courses"), icon: "menu-book", emoji: "🎓", tint: "#2563EB" },
  { href: "/town-heroes", title: msg("mobile.menu.townHeroes", "Town heroes"), hint: msg("mobile.menu.townHeroesHint", "Local people"), icon: "emoji-events", emoji: "🦸", tint: "#F59E0B" },
  { href: "/gratitude", title: msg("mobile.menu.gratitude", "Gratitude"), hint: msg("mobile.menu.gratitudeHint", "Thank someone"), icon: "volunteer-activism", emoji: "💛", tint: "#EC4899" },
  { href: "/confessions", title: msg("mobile.menu.confessions", "Confessions"), hint: msg("mobile.menu.confessionsHint", "Say it anonymously"), icon: "format-quote", emoji: "💭", tint: "#7C3AED" },
  { href: "/journal", title: msg("mobile.menu.journal", "Journal"), hint: msg("mobile.menu.journalHint", "Private"), icon: "menu-book", glyph: "📓", emoji: "📓", tint: "#0891B2" },
  { href: "/progress", title: msg("mobile.menu.progress", "Progress"), hint: msg("mobile.menu.progressHint", "Streaks & badges"), icon: "poll", glyph: "🌱", emoji: "🌱", tint: "#F59E0B" },
  { href: "/support", title: msg("mobile.support.menuTitle", "Help & support"), hint: msg("mobile.support.menuHint", "Ask us, complain or appeal"), icon: "support-agent", emoji: "🎧", tint: "#0EA5E9" },
  { href: "/saved", title: msg("mobile.menu.saved", "Saved"), hint: msg("mobile.menu.savedHint", "Bookmarks"), icon: "bookmark-border", emoji: "🔖", tint: "#14B8A6" },
];

/** Discover's EXPLORE grid, in the design's order. */
export const EXPLORE_HREFS = ["/groups", "/events", "/petitions", "/campaigns", "/places", "/live", "/cavalry", "/education"] as const;
/** Discover's second grid: the rest of what the old top-bar menu reached. */
export const MORE_HREFS = ["/articles", "/library", "/chatrooms", "/town-heroes", "/gratitude", "/confessions"] as const;

export const destination = (href: string): Destination | undefined => DESTINATIONS.find((d) => d.href === href);
