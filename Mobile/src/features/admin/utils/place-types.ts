import { msg, type Msg } from "@/lib/i18n";
import type { AdminContent } from "@/types/api-types";

/** `{ value, label, emoji }`; the label is a `msg()`, translated at render time with `t.msg(label)`. */
function option<V extends string>(value: V, label: Msg, emoji: string) {
  return { value, label, emoji };
}

/** Place types with the labels/emoji the directory uses (places-money.md). */
export const PLACE_TYPES: readonly { value: AdminContent.AdminPlaceType; label: Msg; emoji: string }[] = [
  option("RECOVERY_PROGRAM", msg("mobile.admin.placeType.recoveryProgram", "Recovery programme"), "🌱"),
  option("CLINIC", msg("mobile.admin.placeType.clinic", "Clinic"), "🏥"),
  option("COUNSELLING", msg("mobile.admin.placeType.counselling", "Counselling"), "💬"),
  option("CHURCH", msg("mobile.admin.placeType.church", "Faith group"), "⛪"),
  option("FOOD_BANK", msg("mobile.admin.placeType.foodBank", "Food bank"), "🥫"),
  option("ANIMAL_SHELTER", msg("mobile.admin.placeType.animalShelter", "Animal shelter"), "🐾"),
  option("SHELTER", msg("mobile.admin.placeType.shelter", "Shelter"), "🏠"),
  option("COMMUNITY_CENTRE", msg("mobile.admin.placeType.communityCentre", "Community centre"), "🏛️"),
  option("DONATING_BUSINESS", msg("mobile.admin.placeType.donatingBusiness", "Donating business"), "🎁"),
  option("ELDERLY_CARE", msg("mobile.admin.placeType.elderlyCare", "Elderly care"), "🧓"),
  option("OTHER", msg("mobile.admin.placeType.other", "Other"), "📍"),
];

export function placeTypeMeta(t: AdminContent.AdminPlaceType) {
  // Unknown type: show the raw value (t.msg falls back to the English).
  return PLACE_TYPES.find((x) => x.value === t) ?? { value: t, label: { key: "", english: t } as Msg, emoji: "📍" };
}

/** Report kind → label; translate with `t.msg(PLACE_REPORT_KINDS[kind])`. */
export const PLACE_REPORT_KINDS: Record<AdminContent.AdminPlaceReportKind, Msg> = {
  CLOSED_DOWN: msg("mobile.admin.placeReportKind.closedDown", "It has closed down"),
  MOVED: msg("mobile.admin.placeReportKind.moved", "It has moved"),
  WRONG_DETAILS: msg("mobile.admin.placeReportKind.wrongDetails", "The details are wrong"),
  DUPLICATE: msg("mobile.admin.placeReportKind.duplicate", "It's listed twice"),
  NOT_APPROPRIATE: msg("mobile.admin.placeReportKind.notAppropriate", "It doesn't belong here"),
  OTHER: msg("mobile.admin.placeReportKind.other", "Something else"),
};
