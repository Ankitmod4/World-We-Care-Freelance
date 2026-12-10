/**
 * Profile background presets: what shows behind a member's profile header
 * when they have no cover photo. Chosen in the app's Appearance screen.
 *
 * Only the ids live here (the server validates and stores them); how each
 * one looks is drawn by the app (Mobile/src/features/profile/backgrounds.ts),
 * keyed by the same ids. `null` = none (the default artwork).
 */
export const PROFILE_BACKGROUND_IDS = [
  // solid
  "solid:violet", "solid:indigo", "solid:sky", "solid:teal", "solid:green", "solid:gold",
  "solid:amber", "solid:coral", "solid:rose", "solid:berry", "solid:plum", "solid:slate",
  // gradient
  "gradient:aurora", "gradient:orchid", "gradient:sunset", "gradient:ocean",
  "gradient:meadow", "gradient:dusk", "gradient:ember", "gradient:blush",
  // pattern
  "pattern:dots-aurora", "pattern:stripes-teal", "pattern:grid-violet",
  "pattern:dots-ocean", "pattern:dots-sunset", "pattern:dots-night",
] as const;

export type ProfileBackgroundId = (typeof PROFILE_BACKGROUND_IDS)[number];

export function isProfileBackground(v: unknown): v is ProfileBackgroundId {
  return typeof v === "string" && (PROFILE_BACKGROUND_IDS as readonly string[]).includes(v);
}

/** A stored value read back: anything no longer in the list reads as none. */
export function parseProfileBackground(v: string | null | undefined): ProfileBackgroundId | null {
  return isProfileBackground(v) ? v : null;
}
