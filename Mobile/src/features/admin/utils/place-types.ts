import type { AdminContent } from "@/types/api-types";

/** Place types with the labels/emoji the directory uses (places-money.md). */
export const PLACE_TYPES: readonly { value: AdminContent.AdminPlaceType; label: string; emoji: string }[] = [
  { value: "RECOVERY_PROGRAM", label: "Recovery programme", emoji: "🌱" },
  { value: "CLINIC", label: "Clinic", emoji: "🏥" },
  { value: "COUNSELLING", label: "Counselling", emoji: "💬" },
  { value: "CHURCH", label: "Faith group", emoji: "⛪" },
  { value: "FOOD_BANK", label: "Food bank", emoji: "🥫" },
  { value: "ANIMAL_SHELTER", label: "Animal shelter", emoji: "🐾" },
  { value: "SHELTER", label: "Shelter", emoji: "🏠" },
  { value: "COMMUNITY_CENTRE", label: "Community centre", emoji: "🏛️" },
  { value: "DONATING_BUSINESS", label: "Donating business", emoji: "🎁" },
  { value: "OTHER", label: "Other", emoji: "📍" },
];

export function placeTypeMeta(t: AdminContent.AdminPlaceType) {
  return PLACE_TYPES.find((x) => x.value === t) ?? { value: t, label: t, emoji: "📍" };
}

export const PLACE_REPORT_KINDS: Record<AdminContent.AdminPlaceReportKind, string> = {
  CLOSED_DOWN: "It has closed down",
  MOVED: "It has moved",
  WRONG_DETAILS: "The details are wrong",
  DUPLICATE: "It's listed twice",
  NOT_APPROPRIATE: "It doesn't belong here",
  OTHER: "Something else",
};
