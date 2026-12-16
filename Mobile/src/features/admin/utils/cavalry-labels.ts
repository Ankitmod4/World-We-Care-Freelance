/** Labels and colours for Cavalry (Rescue and First Responders) on the admin live and request screens. */
import { msg, type Msg } from "@/lib/i18n";
import { statusColors } from "@/theme";
import type { AdminAction, Cavalry, MessagingLive as ML, Verification } from "@/types/api-types";

/** The section badge on categories and streams. */
export const CAVALRY_SECTION: Record<ML.CavalrySection, { label: Msg; emoji: string; color: string }> = {
  RESCUE: { label: msg("mobile.admin.cavalry.sectionRescue", "Rescue"), emoji: "🛟", color: statusColors.warning },
  FIRST_RESPONDERS: { label: msg("mobile.admin.cavalry.sectionFirstResponders", "First Responders"), emoji: "🚑", color: statusColors.danger },
};

export const CAVALRY_SECTIONS: readonly ML.CavalrySection[] = ["RESCUE", "FIRST_RESPONDERS"];

/**
 * What a new category usually gets when it is filed under a section
 * (worldwecare.com/src/lib/broadcast-rules.ts). The admin can change them.
 */
export const CAVALRY_SECTION_DEFAULTS: Record<ML.CavalrySection, { broadcastRule: ML.LiveBroadcastRule; donationsVerifiedOnly: boolean }> = {
  RESCUE: { broadcastRule: "ANYONE", donationsVerifiedOnly: true },
  FIRST_RESPONDERS: { broadcastRule: "VERIFIED_RESPONDER", donationsVerifiedOnly: true },
};

/** "Who can go live": `label` for the picker, `short` for the list pill. */
export const BROADCAST_RULE: Record<ML.LiveBroadcastRule, { label: Msg; short: Msg }> = {
  ANYONE: {
    label: msg("mobile.admin.cavalry.ruleAnyone", "Anyone signed in"),
    short: msg("mobile.admin.cavalry.ruleAnyoneShort", "Anyone"),
  },
  VERIFIED: {
    label: msg("mobile.admin.cavalry.ruleVerified", "Any verified member (responder, teacher or organisation)"),
    short: msg("mobile.admin.cavalry.ruleVerifiedShort", "Verified members only"),
  },
  VERIFIED_RESPONDER: {
    label: msg("mobile.admin.cavalry.ruleResponder", "Verified first responders only"),
    short: msg("mobile.admin.cavalry.ruleResponderShort", "Responders only"),
  },
  VERIFIED_RESPONDER_OR_ORGANIZATION: {
    label: msg("mobile.admin.cavalry.ruleResponderOrOrg", "Verified first responders or rescue organisations"),
    short: msg("mobile.admin.cavalry.ruleResponderOrOrgShort", "Responders or organisations"),
  },
  VERIFIED_ORGANIZATION: {
    label: msg("mobile.admin.cavalry.ruleOrganization", "Verified rescue organisations only"),
    short: msg("mobile.admin.cavalry.ruleOrganizationShort", "Organisations only"),
  },
  VERIFIED_TEACHER: {
    label: msg("mobile.admin.cavalry.ruleTeacher", "Verified teachers only"),
    short: msg("mobile.admin.cavalry.ruleTeacherShort", "Teachers only"),
  },
};

export const BROADCAST_RULES: readonly ML.LiveBroadcastRule[] = ["ANYONE", "VERIFIED", "VERIFIED_RESPONDER", "VERIFIED_RESPONDER_OR_ORGANIZATION", "VERIFIED_ORGANIZATION", "VERIFIED_TEACHER"];

/** The owner badges on the stream list. Teachers get none here: only responders and organisations count for Cavalry. */
export const OWNER_VERIFIED: Partial<Record<Verification.Kind, { label: Msg; emoji: string }>> = {
  RESPONDER: { label: msg("mobile.admin.cavalry.verifiedResponder", "Verified responder"), emoji: "🚑" },
  ORGANIZATION: { label: msg("mobile.admin.cavalry.verifiedOrganisation", "Verified organisation"), emoji: "🏛️" },
};

/* ── Help requests (Rescue) and incident reports (First Responders) ── */

/** What a Rescue help request asks for. */
export const RESCUE_KIND: Record<Cavalry.RescueKind, { label: Msg; emoji: string }> = {
  FOOD: { label: msg("mobile.admin.cavalry.req.kindFood", "Food"), emoji: "🍲" },
  SHELTER: { label: msg("mobile.admin.cavalry.req.kindShelter", "Shelter"), emoji: "🏠" },
  CLOTHING: { label: msg("mobile.admin.cavalry.req.kindClothing", "Clothing"), emoji: "🧥" },
  MEDICAL: { label: msg("mobile.admin.cavalry.req.kindMedical", "Medical help"), emoji: "🩺" },
  ANIMAL: { label: msg("mobile.admin.cavalry.req.kindAnimal", "Animal rescue"), emoji: "🐾" },
  TRANSPORT: { label: msg("mobile.admin.cavalry.req.kindTransport", "Transport"), emoji: "🚐" },
  SUPPLIES: { label: msg("mobile.admin.cavalry.req.kindSupplies", "Supplies"), emoji: "📦" },
  COMMUNITY: { label: msg("mobile.admin.cavalry.req.kindCommunity", "Community help"), emoji: "🤝" },
  ELDERLY: { label: msg("mobile.admin.cavalry.req.kindElderly", "Older person in need"), emoji: "🧓" },
  OTHER: { label: msg("mobile.admin.cavalry.req.kindOther", "Other"), emoji: "🛟" },
};

/** What a First Responders incident report is about. */
export const INCIDENT_KIND: Record<Cavalry.IncidentKind, { label: Msg; emoji: string }> = {
  NATURAL_DISASTER: { label: msg("mobile.admin.cavalry.req.kindNaturalDisaster", "Natural disaster"), emoji: "🌪️" },
  ACCIDENT: { label: msg("mobile.admin.cavalry.req.kindAccident", "Accident"), emoji: "🚗" },
  FIRE: { label: msg("mobile.admin.cavalry.req.kindFire", "Fire"), emoji: "🔥" },
  MEDICAL_EMERGENCY: { label: msg("mobile.admin.cavalry.req.kindMedicalEmergency", "Medical emergency"), emoji: "🚑" },
  ANIMAL_EMERGENCY: { label: msg("mobile.admin.cavalry.req.kindAnimalEmergency", "Animal emergency"), emoji: "🐾" },
  MISSING_PERSON: { label: msg("mobile.admin.cavalry.req.kindMissingPerson", "Missing person"), emoji: "🔎" },
  RESCUE_OPERATION: { label: msg("mobile.admin.cavalry.req.kindRescueOperation", "Emergency rescue operation"), emoji: "🛟" },
  COMMUNITY_SAFETY: { label: msg("mobile.admin.cavalry.req.kindCommunitySafety", "Community safety"), emoji: "🛡" },
  PUBLIC_UPDATE: { label: msg("mobile.admin.cavalry.req.kindPublicUpdate", "Public update"), emoji: "📢" },
  CRIME: { label: msg("mobile.admin.cavalry.req.kindCrime", "Crime"), emoji: "🚨" },
  CORRUPTION: { label: msg("mobile.admin.cavalry.req.kindCorruption", "Corruption"), emoji: "⚖️" },
  OTHER: { label: msg("mobile.admin.cavalry.req.kindIncidentOther", "Other incident"), emoji: "🚑" },
};

/** The kind label for a request in either section; unknown kinds get null (show humanize()). */
export function aidKindLabel(section: ML.CavalrySection, kind: string): { label: Msg; emoji: string } | null {
  const table: Record<string, { label: Msg; emoji: string }> = section === "RESCUE" ? RESCUE_KIND : INCIDENT_KIND;
  return table[kind] ?? null;
}

export const AID_URGENCY: Record<Cavalry.AidUrgency, { label: Msg; color: string }> = {
  LOW: { label: msg("mobile.admin.cavalry.req.urgencyLow", "Low"), color: statusColors.neutral },
  MEDIUM: { label: msg("mobile.admin.cavalry.req.urgencyMedium", "Medium"), color: statusColors.gold },
  HIGH: { label: msg("mobile.admin.cavalry.req.urgencyHigh", "High"), color: statusColors.warning },
  CRITICAL: { label: msg("mobile.admin.cavalry.req.urgencyCritical", "Critical"), color: statusColors.danger },
};

export const AID_STATUS: Record<Cavalry.AidStatus, { label: Msg; color: string }> = {
  PENDING: { label: msg("mobile.admin.cavalry.req.statusPending", "Waiting for review"), color: statusColors.warning },
  OPEN: { label: msg("mobile.admin.cavalry.req.statusOpen", "Open"), color: statusColors.success },
  IN_PROGRESS: { label: msg("mobile.admin.cavalry.req.statusInProgress", "In progress"), color: statusColors.gold },
  RESOLVED: { label: msg("mobile.admin.cavalry.req.statusResolved", "Resolved"), color: statusColors.neutral },
  CLOSED: { label: msg("mobile.admin.cavalry.req.statusClosed", "Closed"), color: statusColors.neutral },
  REMOVED: { label: msg("mobile.admin.cavalry.req.statusRemoved", "Taken down"), color: statusColors.danger },
};

/** The queue's status chips. */
export const AID_FILTER: Record<Cavalry.AidAdminFilter, Msg> = {
  PENDING: msg("mobile.admin.cavalry.req.filterPending", "Waiting"),
  REPORTED: msg("mobile.admin.cavalry.req.filterReported", "Reported"),
  ACTIVE: msg("mobile.admin.cavalry.req.filterActive", "Active"),
  COMPLETED: msg("mobile.admin.cavalry.req.filterCompleted", "Completed"),
  DONE: msg("mobile.admin.cavalry.req.filterDone", "Resolved or closed"),
  REMOVED: msg("mobile.admin.cavalry.req.filterRemoved", "Taken down"),
  ALL: msg("mobile.admin.cavalry.req.filterAll", "All"),
};

export const AID_FILTERS: readonly Cavalry.AidAdminFilter[] = ["PENDING", "REPORTED", "ACTIVE", "COMPLETED", "DONE", "REMOVED", "ALL"];

export const AID_HELD_REASON: Record<string, Msg> = {
  WORDS: msg("mobile.admin.cavalry.req.heldWords", "Held: banned words"),
};

export const AID_REPORT_REASON: Record<Cavalry.AidReportReason, Msg> = {
  MISLEADING: msg("mobile.admin.cavalry.req.reasonMisleading", "Misleading or fake"),
  UNSAFE: msg("mobile.admin.cavalry.req.reasonUnsafe", "Unsafe"),
  PRIVACY: msg("mobile.admin.cavalry.req.reasonPrivacy", "Shares private details"),
  SPAM: msg("mobile.admin.cavalry.req.reasonSpam", "Spam"),
  OTHER: msg("mobile.admin.cavalry.req.reasonOther", "Something else"),
};

/** Why the writer of an update could post it. */
export const AID_UPDATE_ROLE: Record<Cavalry.AidUpdateRole, Msg> = {
  AUTHOR: msg("mobile.admin.cavalry.req.roleAuthor", "Author"),
  VOLUNTEER: msg("mobile.admin.cavalry.req.roleVolunteer", "Volunteer"),
  RESPONDER: msg("mobile.admin.cavalry.req.roleResponder", "Responder"),
  ORGANIZATION: msg("mobile.admin.cavalry.req.roleOrganization", "Organisation"),
  ADMIN: msg("mobile.admin.cavalry.req.roleAdmin", "World We Care team"),
};

export const AID_VOLUNTEER_STATUS: Record<Cavalry.AidVolunteerStatus, { label: Msg; color: string }> = {
  OFFERED: { label: msg("mobile.admin.cavalry.req.volunteerOffered", "Offered"), color: statusColors.warning },
  ACCEPTED: { label: msg("mobile.admin.cavalry.req.volunteerAccepted", "Accepted"), color: statusColors.success },
  DECLINED: { label: msg("mobile.admin.cavalry.req.volunteerDeclined", "Declined"), color: statusColors.neutral },
  WITHDRAWN: { label: msg("mobile.admin.cavalry.req.volunteerWithdrawn", "Withdrawn"), color: statusColors.neutral },
};

/** The decision buttons (`actions` in the detail). */
export const AID_DECISION: Record<Cavalry.AidDecision, Msg> = {
  approve: msg("mobile.admin.cavalry.req.decisionApprove", "Approve"),
  remove: msg("mobile.admin.cavalry.req.decisionRemove", "Take down"),
  restore: msg("mobile.admin.cavalry.req.decisionRestore", "Restore"),
  resolve: msg("mobile.admin.cavalry.req.decisionResolve", "Mark resolved"),
  close: msg("mobile.admin.cavalry.req.decisionClose", "Close"),
  reopen: msg("mobile.admin.cavalry.req.decisionReopen", "Reopen"),
};

/** History lines; anything else falls back to humanize(). */
export const AID_HISTORY_ACTION: Partial<Record<AdminAction, Msg>> = {
  AID_REQUEST_APPROVED: msg("mobile.admin.cavalry.req.historyApproved", "Approved"),
  AID_REQUEST_REMOVED: msg("mobile.admin.cavalry.req.historyRemoved", "Taken down"),
  AID_REQUEST_RESTORED: msg("mobile.admin.cavalry.req.historyRestored", "Restored"),
  AID_REQUEST_STATUS_CHANGED: msg("mobile.admin.cavalry.req.historyStatusChanged", "Status changed"),
  AID_UPDATE_REMOVED: msg("mobile.admin.cavalry.req.historyUpdateRemoved", "Update removed"),
  AID_REPORT_CLOSED: msg("mobile.admin.cavalry.req.historyReportClosed", "Report closed"),
  CONTENT_MARKED_SENSITIVE: msg("mobile.admin.cavalry.req.historyMarkedSensitive", "Content warning added"),
  CONTENT_UNMARKED_SENSITIVE: msg("mobile.admin.cavalry.req.historyUnmarkedSensitive", "Content warning removed"),
};
