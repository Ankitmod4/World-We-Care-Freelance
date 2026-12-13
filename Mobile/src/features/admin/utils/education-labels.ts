/** Labels and colours for Education course review on the admin screens. */
import { msg, type Msg } from "@/lib/i18n";
import { statusColors } from "@/theme";
import type { AdminAction, Education, Verification } from "@/types/api-types";

export const COURSE_STATUS: Record<Education.CourseStatus, { label: Msg; color: string }> = {
  DRAFT: { label: msg("mobile.admin.edu.statusDraft", "Draft"), color: statusColors.neutral },
  PENDING: { label: msg("mobile.admin.edu.statusPending", "Waiting for review"), color: statusColors.warning },
  PUBLISHED: { label: msg("mobile.admin.edu.statusPublished", "Published"), color: statusColors.success },
  REJECTED: { label: msg("mobile.admin.edu.statusRejected", "Sent back"), color: statusColors.gold },
  ARCHIVED: { label: msg("mobile.admin.edu.statusArchived", "Archived"), color: statusColors.neutral },
  REMOVED: { label: msg("mobile.admin.edu.statusRemoved", "Taken down"), color: statusColors.danger },
};

/** The queue's status chips. */
export const COURSE_FILTER: Record<Education.CourseAdminFilter, Msg> = {
  PENDING: msg("mobile.admin.edu.filterPending", "Waiting"),
  PUBLISHED: msg("mobile.admin.edu.filterPublished", "Published"),
  REJECTED: msg("mobile.admin.edu.filterRejected", "Sent back"),
  ARCHIVED: msg("mobile.admin.edu.filterArchived", "Archived"),
  REMOVED: msg("mobile.admin.edu.filterRemoved", "Taken down"),
  DRAFT: msg("mobile.admin.edu.filterDraft", "Drafts"),
  ALL: msg("mobile.admin.edu.filterAll", "All"),
};

export const COURSE_FILTERS: readonly Education.CourseAdminFilter[] = ["PENDING", "PUBLISHED", "REJECTED", "ARCHIVED", "REMOVED", "DRAFT", "ALL"];

export const COURSE_LEVEL: Record<Education.CourseLevel, Msg> = {
  BEGINNER: msg("mobile.admin.edu.levelBeginner", "Beginner"),
  INTERMEDIATE: msg("mobile.admin.edu.levelIntermediate", "Intermediate"),
  ADVANCED: msg("mobile.admin.edu.levelAdvanced", "Advanced"),
  ALL_LEVELS: msg("mobile.admin.edu.levelAll", "All levels"),
};

export const COURSE_AUDIENCE: Record<Education.CourseAudience, { label: Msg; emoji: string }> = {
  ADULTS: { label: msg("mobile.admin.edu.audienceAdults", "Adults"), emoji: "🧑" },
  TEENS: { label: msg("mobile.admin.edu.audienceTeens", "Teens (13–17)"), emoji: "🧑‍🎓" },
  CHILDREN: { label: msg("mobile.admin.edu.audienceChildren", "Children (under 13)"), emoji: "🧒" },
  ALL_AGES: { label: msg("mobile.admin.edu.audienceAllAges", "All ages"), emoji: "👪" },
};

/** Audiences that need a teacher verified to work with children. */
export function audienceNeedsChildren(audience: Education.CourseAudience): boolean {
  return audience === "TEENS" || audience === "CHILDREN" || audience === "ALL_AGES";
}

export const COURSE_SESSION_STATUS: Record<Education.SessionStatus, { label: Msg; color: string }> = {
  SCHEDULED: { label: msg("mobile.admin.edu.sessionScheduled", "Scheduled"), color: statusColors.success },
  CANCELLED: { label: msg("mobile.admin.edu.sessionCancelled", "Cancelled"), color: statusColors.danger },
  COMPLETED: { label: msg("mobile.admin.edu.sessionCompleted", "Done"), color: statusColors.neutral },
};

export const COURSE_ENROLLMENT_STATUS: Record<Education.EnrollmentStatus, Msg> = {
  ACTIVE: msg("mobile.admin.edu.enrolActive", "{count} enrolled"),
  CANCELLED: msg("mobile.admin.edu.enrolCancelled", "{count} left"),
  REMOVED: msg("mobile.admin.edu.enrolRemoved", "{count} removed by the teacher"),
};

/** The teacher's verification, as the reviewer sees it. */
export const TEACHER_VERIFICATION: Record<Verification.Status, { label: Msg; color: string }> = {
  DRAFT: { label: msg("mobile.admin.edu.verifDraft", "Teacher verification: not sent"), color: statusColors.neutral },
  SUBMITTED: { label: msg("mobile.admin.edu.verifSubmitted", "Teacher verification: waiting"), color: statusColors.warning },
  NEEDS_INFO: { label: msg("mobile.admin.edu.verifNeedsInfo", "Teacher verification: needs info"), color: statusColors.warning },
  APPROVED: { label: msg("mobile.admin.edu.verifApproved", "Verified teacher"), color: statusColors.success },
  REJECTED: { label: msg("mobile.admin.edu.verifRejected", "Teacher verification: rejected"), color: statusColors.danger },
  SUSPENDED: { label: msg("mobile.admin.edu.verifSuspended", "Teacher verification: suspended"), color: statusColors.danger },
};

/** The decision buttons (`actions` in the detail). */
export const COURSE_DECISION: Record<Education.CourseDecision, Msg> = {
  approve: msg("mobile.admin.edu.decisionApprove", "Publish"),
  reject: msg("mobile.admin.edu.decisionReject", "Send back"),
  remove: msg("mobile.admin.edu.decisionRemove", "Take down"),
  restore: msg("mobile.admin.edu.decisionRestore", "Restore"),
};

/** History lines; anything else falls back to humanize(). */
export const COURSE_HISTORY_ACTION: Partial<Record<AdminAction, Msg>> = {
  COURSE_APPROVED: msg("mobile.admin.edu.historyApproved", "Published"),
  COURSE_REJECTED: msg("mobile.admin.edu.historyRejected", "Sent back"),
  COURSE_REMOVED: msg("mobile.admin.edu.historyRemoved", "Taken down"),
  COURSE_RESTORED: msg("mobile.admin.edu.historyRestored", "Restored"),
  COURSE_MATERIAL_REMOVED: msg("mobile.admin.edu.historyMaterialRemoved", "Material removed"),
};
