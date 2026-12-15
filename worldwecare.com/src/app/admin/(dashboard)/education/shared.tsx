"use client";

/**
 * Small pieces the Education admin pages share: the words and the
 * pills. The pill, the date, the toast and the reason modal are the
 * Confession Wall's, and the POST helper is Cavalry's, so every
 * review queue looks and behaves the same.
 *
 * LITERAL t() CALLS, so the string extractor can find them.
 */

import { useT } from "@/components/site/locale-context";
import type { getCourseAdmin, listCoursesAdmin } from "@/lib/courses-admin";
import { Pill } from "../confessions/shared";
import { CHILD_AUDIENCES, type FilterTab } from "./constants";

export { Pill, ReasonModal, SectionTitle, When, useToast, type ReasonRequest } from "../confessions/shared";
export { postJson, type PostResult } from "../cavalry/shared";

export type CourseList = Awaited<ReturnType<typeof listCoursesAdmin>>;
export type CourseListItem = CourseList["items"][number];
export type CourseDetail = Awaited<ReturnType<typeof getCourseAdmin>>;
export type CourseStatus = CourseDetail["item"]["status"];
export type CourseLevel = CourseDetail["item"]["level"];
export type CourseAudience = CourseDetail["item"]["audience"];
export type CourseDecision = CourseDetail["actions"][number];
type T = ReturnType<typeof useT>;
type Tone = "neutral" | "warning" | "brand" | "success" | "danger";

/** Every word these pages show about courses. */
export function eduAdminLabels(t: T) {
  const filters: Record<FilterTab, string> = {
    PENDING: t("admin.edu.filterPending", "Waiting for review"),
    PUBLISHED: t("admin.edu.filterPublished", "Published"),
    REJECTED: t("admin.edu.filterRejected", "Sent back"),
    ARCHIVED: t("admin.edu.filterArchived", "Archived"),
    REMOVED: t("admin.edu.filterRemoved", "Taken down"),
    DRAFT: t("admin.edu.filterDraft", "Drafts"),
    ALL: t("admin.edu.filterAll", "All"),
  };
  const statuses: Record<CourseStatus, string> = {
    DRAFT: t("admin.edu.statusDraft", "Draft"),
    PENDING: t("admin.edu.statusPending", "Waiting for review"),
    PUBLISHED: t("admin.edu.statusPublished", "Published"),
    REJECTED: t("admin.edu.statusRejected", "Sent back"),
    ARCHIVED: t("admin.edu.statusArchived", "Archived"),
    REMOVED: t("admin.edu.statusRemoved", "Taken down"),
  };
  const levels: Record<CourseLevel, string> = {
    BEGINNER: t("admin.edu.levelBeginner", "Beginner"),
    INTERMEDIATE: t("admin.edu.levelIntermediate", "Intermediate"),
    ADVANCED: t("admin.edu.levelAdvanced", "Advanced"),
    ALL_LEVELS: t("admin.edu.levelAll", "All levels"),
  };
  const audiences: Record<CourseAudience, string> = {
    ADULTS: t("admin.edu.audienceAdults", "Adults"),
    TEENS: t("admin.edu.audienceTeens", "Teens (13–17)"),
    CHILDREN: t("admin.edu.audienceChildren", "Children (under 13)"),
    ALL_AGES: t("admin.edu.audienceAllAges", "All ages"),
  };
  const sessionStatuses: Record<string, string> = {
    SCHEDULED: t("admin.edu.sessionScheduled", "Scheduled"),
    CANCELLED: t("admin.edu.sessionCancelled", "Cancelled"),
    COMPLETED: t("admin.edu.sessionCompleted", "Done"),
  };
  const enrollmentStatuses: Record<"ACTIVE" | "CANCELLED" | "REMOVED", string> = {
    ACTIVE: t("admin.edu.enrolActive", "Enrolled"),
    CANCELLED: t("admin.edu.enrolCancelled", "Left"),
    REMOVED: t("admin.edu.enrolRemoved", "Removed by the teacher"),
  };
  const verificationStatuses: Record<string, string> = {
    DRAFT: t("admin.edu.verDraft", "Not sent yet"),
    SUBMITTED: t("admin.edu.verSubmitted", "Waiting for review"),
    NEEDS_INFO: t("admin.edu.verNeedsInfo", "Asked for more information"),
    APPROVED: t("admin.edu.verApproved", "Verified teacher"),
    REJECTED: t("admin.edu.verRejected", "Turned down"),
    SUSPENDED: t("admin.edu.verSuspended", "Suspended"),
  };
  const decisions: Record<CourseDecision, { label: string; done: string }> = {
    approve: {
      label: t("admin.edu.approve", "Publish"),
      done: t("admin.edu.approved", "Published. The teacher has been told."),
    },
    reject: {
      label: t("admin.edu.reject", "Send back"),
      done: t("admin.edu.rejected", "Sent back. The teacher has your note."),
    },
    remove: {
      label: t("admin.edu.remove", "Take down"),
      done: t("admin.edu.removed", "Taken down. The teacher and the students have been told."),
    },
    restore: {
      label: t("admin.edu.restore", "Restore"),
      done: t("admin.edu.restored", "Restored. The teacher has been told."),
    },
  };
  const history: Record<string, string> = {
    COURSE_APPROVED: t("admin.edu.hApproved", "Published"),
    COURSE_REJECTED: t("admin.edu.hRejected", "Sent back"),
    COURSE_REMOVED: t("admin.edu.hRemoved", "Taken down"),
    COURSE_RESTORED: t("admin.edu.hRestored", "Restored"),
    COURSE_REVIEW_HIDDEN: t("admin.edu.hReviewHidden", "Review hidden"),
    COURSE_REVIEW_RESTORED: t("admin.edu.hReviewRestored", "Review shown again"),
  };
  return { filters, statuses, levels, audiences, sessionStatuses, enrollmentStatuses, verificationStatuses, decisions, history };
}
export type EduAdminLabels = ReturnType<typeof eduAdminLabels>;

/* ── pills ─────────────────────────────────────────────────────── */

const STATUS_TONE: Record<CourseStatus, Tone> = {
  DRAFT: "neutral",
  PENDING: "warning",
  PUBLISHED: "success",
  REJECTED: "danger",
  ARCHIVED: "neutral",
  REMOVED: "danger",
};

export function StatusPill({ status, L }: { status: CourseStatus; L: EduAdminLabels }) {
  return (
    <Pill tone={STATUS_TONE[status]} dot>
      {L.statuses[status]}
    </Pill>
  );
}

/** Teens, children and all ages are flagged: the teacher must be verified to work with children. */
export function AudiencePill({ audience, L }: { audience: CourseAudience; L: EduAdminLabels }) {
  return <Pill tone={isChildAudience(audience) ? "brand" : "neutral"}>{L.audiences[audience]}</Pill>;
}

export function LevelPill({ level, L }: { level: CourseLevel; L: EduAdminLabels }) {
  return <Pill>{L.levels[level]}</Pill>;
}

export function CategoryPill({ category }: { category: { name: string; emoji: string | null } | null }) {
  if (!category) return null;
  return (
    <Pill tone="brand">
      {category.emoji ? `${category.emoji} ` : ""}
      {category.name}
    </Pill>
  );
}

export function isChildAudience(a: CourseAudience): boolean {
  return (CHILD_AUDIENCES as readonly string[]).includes(a);
}
