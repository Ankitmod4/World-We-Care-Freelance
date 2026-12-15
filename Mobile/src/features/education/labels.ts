/** Labels for Education that live outside components. Translate with `t.msg()`. */
import { msg, type Msg } from "@/lib/i18n";
import { statusColors } from "@/theme";
import type { Education as Ed } from "@/types/api-types";

/** Limits, the same as the server (worldwecare.com/src/lib/courses.ts COURSE_LIMITS and teachers.ts). */
export const COURSE_LIMITS = {
  titleMin: 5,
  titleMax: 160,
  summaryMin: 10,
  summaryMax: 300,
  descriptionMin: 50,
  descriptionMax: 10000,
  outcomesMax: 3000,
  languageMin: 2,
  languageMax: 40,
  maxStudentsMax: 1000,
  sessionTitleMin: 2,
  sessionTitleMax: 160,
  sessionDescriptionMax: 2000,
  sessionMinMinutes: 15,
  sessionMaxMinutes: 480,
  sessionsMax: 200,
  headlineMax: 160,
  bioMax: 3000,
  subjectsMax: 300,
  languagesMax: 200,
  websiteMax: 300,
  qualificationsMax: 2000,
  experienceMax: 70,
  removeReasonMax: 500,
  cancelReasonMax: 500,
  meetingUrlMax: 500,
} as const;

/** The Classes live category (Education part 4): only verified teachers go live in it. */
export const CLASSES_LIVE_CATEGORY = "classes";

/** Children's profiles, the same as the server (worldwecare.com/src/lib/families.ts). */
export const FAMILY_LIMITS = {
  maxChildren: 10,
  minAge: 3,
  maxAge: 17,
  nameMax: 60,
} as const;

/** Birth years the server accepts for a child (ages 3 to 17 this year), youngest first. */
export function childBirthYears(now = new Date()): number[] {
  const y = now.getUTCFullYear();
  return Array.from({ length: 16 }, (_, i) => y - 3 - i);
}

/** A course's status pill. */
export const COURSE_STATUS: Record<Ed.CourseStatus, { label: Msg; color: string }> = {
  DRAFT: { label: msg("mobile.edu.statusDraft", "Draft"), color: statusColors.neutral },
  PENDING: { label: msg("mobile.edu.statusPending", "Sent for review"), color: statusColors.warning },
  PUBLISHED: { label: msg("mobile.edu.statusPublished", "Published"), color: statusColors.success },
  REJECTED: { label: msg("mobile.edu.statusRejected", "Needs changes"), color: statusColors.danger },
  ARCHIVED: { label: msg("mobile.edu.statusArchived", "Archived"), color: statusColors.neutral },
  REMOVED: { label: msg("mobile.edu.statusRemoved", "Taken down"), color: statusColors.danger },
};

/** Levels, in order. */
export const LEVELS: readonly { value: Ed.CourseLevel; label: Msg }[] = [
  { value: "BEGINNER", label: msg("mobile.edu.levelBeginner", "Beginner") },
  { value: "INTERMEDIATE", label: msg("mobile.edu.levelIntermediate", "Intermediate") },
  { value: "ADVANCED", label: msg("mobile.edu.levelAdvanced", "Advanced") },
  { value: "ALL_LEVELS", label: msg("mobile.edu.levelAll", "All levels") },
];

export const LEVEL: Record<Ed.CourseLevel, Msg> = Object.fromEntries(LEVELS.map((l) => [l.value, l.label])) as Record<Ed.CourseLevel, Msg>;

/** Who a course is for, in order. `young` audiences need a teacher verified to work with children. */
export const AUDIENCES: readonly { value: Ed.CourseAudience; label: Msg; hint: Msg; emoji: string; young: boolean }[] = [
  { value: "ADULTS", label: msg("mobile.edu.audienceAdults", "Adults"), hint: msg("mobile.edu.audienceAdultsHint", "18 and over."), emoji: "🧑", young: false },
  { value: "TEENS", label: msg("mobile.edu.audienceTeens", "Teenagers"), hint: msg("mobile.edu.audienceTeensHint", "13 to 17."), emoji: "🎒", young: true },
  { value: "CHILDREN", label: msg("mobile.edu.audienceChildren", "Children"), hint: msg("mobile.edu.audienceChildrenHint", "Under 13."), emoji: "🧒", young: true },
  { value: "ALL_AGES", label: msg("mobile.edu.audienceAllAges", "All ages"), hint: msg("mobile.edu.audienceAllAgesHint", "Anyone, including children."), emoji: "👪", young: true },
];

export const AUDIENCE: Record<Ed.CourseAudience, { label: Msg; emoji: string; young: boolean }> = Object.fromEntries(
  AUDIENCES.map((a) => [a.value, { label: a.label, emoji: a.emoji, young: a.young }]),
) as Record<Ed.CourseAudience, { label: Msg; emoji: string; young: boolean }>;

/** A class's status pill. */
export const SESSION_STATUS: Record<Ed.SessionStatus, { label: Msg; color: string }> = {
  SCHEDULED: { label: msg("mobile.edu.sessionScheduled", "Scheduled"), color: statusColors.success },
  CANCELLED: { label: msg("mobile.edu.sessionCancelled", "Cancelled"), color: statusColors.danger },
  COMPLETED: { label: msg("mobile.edu.sessionCompleted", "Done"), color: statusColors.neutral },
};

/** Catalogue sort chips. */
export const COURSE_SORTS: readonly { value: "new" | "soon" | "popular" | "rating"; label: Msg }[] = [
  { value: "new", label: msg("mobile.edu.sortNew", "Newest") },
  { value: "soon", label: msg("mobile.edu.sortSoon", "Starting soon") },
  { value: "popular", label: msg("mobile.edu.sortPopular", "Most popular") },
  { value: "rating", label: msg("mobile.edu.sortRating", "Top rated") },
];

/** Catalogue format chips: a single place (one-to-one) or a group class. */
export const COURSE_FORMATS: readonly { value: "one-to-one" | "group"; label: Msg }[] = [
  { value: "one-to-one", label: msg("mobile.edu.formatOneToOne", "One-to-one") },
  { value: "group", label: msg("mobile.edu.formatGroup", "Group classes") },
];

/** Quick class lengths in minutes for the class form. */
export const DURATIONS: readonly number[] = [30, 45, 60, 90, 120, 180];
