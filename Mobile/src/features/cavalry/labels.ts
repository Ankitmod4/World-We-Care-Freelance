/** Labels for Cavalry that live outside components. Translate with `t.msg()`. */
import { msg, type Msg } from "@/lib/i18n";
import { statusColors } from "@/theme";
import type { Cavalry as Cv, MessagingLive as L } from "@/types/api-types";

/** The two live sections on the hub. */
export const SECTIONS: Record<L.CavalrySection, { title: Msg; blurb: Msg; emoji: string; empty: Msg }> = {
  RESCUE: {
    title: msg("mobile.cavalry.sectionRescue", "Rescue"),
    blurb: msg("mobile.cavalry.sectionRescueBlurb", "People and animals being helped right now, live from the scene."),
    emoji: "🛟",
    empty: msg("mobile.cavalry.emptyRescue", "Nobody is live in Rescue right now."),
  },
  FIRST_RESPONDERS: {
    title: msg("mobile.cavalry.sectionResponders", "First responders"),
    blurb: msg("mobile.cavalry.sectionRespondersBlurb", "Paramedics, firefighters and rescue teams, live from their work."),
    emoji: "🚑",
    empty: msg("mobile.cavalry.emptyResponders", "No first responders are live right now."),
  },
};

/** Why a member can't go live in a category, by its broadcast rule. */
export const BROADCAST_RULE_NOTE: Record<L.LiveBroadcastRule, Msg> = {
  ANYONE: msg("mobile.cavalry.ruleAnyone", "You can't go live in this category right now."),
  VERIFIED: msg("mobile.cavalry.ruleVerified", "Only verified members can go live here."),
  VERIFIED_RESPONDER: msg("mobile.cavalry.ruleResponder", "Only verified first responders can go live here."),
  VERIFIED_RESPONDER_OR_ORGANIZATION: msg("mobile.cavalry.ruleResponderOrOrg", "Only verified first responders and rescue organisations can go live here."),
  VERIFIED_ORGANIZATION: msg("mobile.cavalry.ruleOrganisation", "Only verified rescue organisations can go live here."),
  VERIFIED_TEACHER: msg("mobile.cavalry.ruleTeacher", "Only verified teachers can go live here."),
};

/* ── Help requests (Rescue) and incident reports (First Responders) ── */

/** Limits, the same as the server (worldwecare.com/src/lib/aid-kinds.ts AID_LIMITS). */
export const AID_LIMITS = {
  titleMin: 5,
  titleMax: 160,
  bodyMin: 20,
  bodyMax: 5000,
  updateMin: 2,
  updateMax: 2000,
  volunteerMessageMax: 500,
  volunteersNeededMax: 500,
  cityMax: 120,
  reportNotesMax: 1000,
} as const;

/** Per section: the words for a request, its list and its buttons. */
export const REQUEST_SECTION: Record<
  L.CavalrySection,
  { listTitle: Msg; listSubtitle: Msg; recentTitle: Msg; ask: Msg; newTitle: Msg; editTitle: Msg; detailTitle: Msg; offer: Msg; offered: Msg; volunteersTitle: Msg; neededLabel: Msg; neededHint: Msg; emptyTitle: Msg; emptyMessage: Msg; emoji: string }
> = {
  RESCUE: {
    listTitle: msg("mobile.cavalry.req.rescueListTitle", "Help requests"),
    listSubtitle: msg("mobile.cavalry.req.rescueListSubtitle", "People and animals who need a hand nearby"),
    recentTitle: msg("mobile.cavalry.req.rescueRecent", "Help requests"),
    ask: msg("mobile.cavalry.req.askForHelp", "Ask for help"),
    newTitle: msg("mobile.cavalry.req.rescueNewTitle", "Ask for help"),
    editTitle: msg("mobile.cavalry.req.rescueEditTitle", "Edit help request"),
    detailTitle: msg("mobile.cavalry.req.rescueDetailTitle", "Help request"),
    offer: msg("mobile.cavalry.req.offerHelp", "Offer to help"),
    offered: msg("mobile.cavalry.req.offeredHelp", "You offered to help"),
    volunteersTitle: msg("mobile.cavalry.req.volunteersTitle", "Volunteers"),
    neededLabel: msg("mobile.cavalry.req.volunteersNeededLabel", "Volunteers needed"),
    neededHint: msg("mobile.cavalry.req.volunteersNeededHint", "0 means you're not asking for volunteers, only sharing the need. Any member can offer to help when this is more than 0."),
    emptyTitle: msg("mobile.cavalry.req.rescueEmptyTitle", "No open help requests"),
    emptyMessage: msg("mobile.cavalry.req.rescueEmptyMessage", "If you or someone near you needs a hand, ask here."),
    emoji: "🛟",
  },
  FIRST_RESPONDERS: {
    listTitle: msg("mobile.cavalry.req.incidentListTitle", "Incident reports"),
    listSubtitle: msg("mobile.cavalry.req.incidentListSubtitle", "Reported by members, answered by verified first responders"),
    recentTitle: msg("mobile.cavalry.req.incidentRecent", "Incident reports"),
    ask: msg("mobile.cavalry.req.reportIncident", "Report an incident"),
    newTitle: msg("mobile.cavalry.req.incidentNewTitle", "Report an incident"),
    editTitle: msg("mobile.cavalry.req.incidentEditTitle", "Edit incident report"),
    detailTitle: msg("mobile.cavalry.req.incidentDetailTitle", "Incident report"),
    offer: msg("mobile.cavalry.req.respond", "Respond"),
    offered: msg("mobile.cavalry.req.responded", "You offered to respond"),
    volunteersTitle: msg("mobile.cavalry.req.respondersTitle", "Responders"),
    neededLabel: msg("mobile.cavalry.req.respondersNeededLabel", "Responders needed"),
    neededHint: msg("mobile.cavalry.req.respondersNeededHint", "How many verified first responders you'd like. Only verified first responders can respond."),
    emptyTitle: msg("mobile.cavalry.req.incidentEmptyTitle", "No open incident reports"),
    emptyMessage: msg("mobile.cavalry.req.incidentEmptyMessage", "Anyone can report an incident. Verified first responders can respond."),
    emoji: "🚑",
  },
};

export type AidKind = Cv.RescueKind | Cv.IncidentKind;

/** The kinds of help request, in order. */
export const RESCUE_KINDS: readonly { value: Cv.RescueKind; label: Msg; emoji: string }[] = [
  { value: "FOOD", label: msg("mobile.cavalry.req.kindFood", "Food"), emoji: "🍲" },
  { value: "SHELTER", label: msg("mobile.cavalry.req.kindShelter", "Shelter"), emoji: "🏠" },
  { value: "CLOTHING", label: msg("mobile.cavalry.req.kindClothing", "Clothing"), emoji: "🎒" },
  { value: "MEDICAL", label: msg("mobile.cavalry.req.kindMedical", "Medical"), emoji: "🏥" },
  { value: "ANIMAL", label: msg("mobile.cavalry.req.kindAnimal", "Animal"), emoji: "🐾" },
  { value: "TRANSPORT", label: msg("mobile.cavalry.req.kindTransport", "Transport"), emoji: "🚗" },
  { value: "SUPPLIES", label: msg("mobile.cavalry.req.kindSupplies", "Supplies"), emoji: "📦" },
  { value: "COMMUNITY", label: msg("mobile.cavalry.req.kindCommunity", "Community"), emoji: "🤝" },
  { value: "ELDERLY", label: msg("mobile.cavalry.req.kindElderly", "Older person in need"), emoji: "🧓" },
  { value: "OTHER", label: msg("mobile.cavalry.req.kindOther", "Other"), emoji: "💬" },
];

/** The kinds of incident, in order. */
export const INCIDENT_KINDS: readonly { value: Cv.IncidentKind; label: Msg; emoji: string }[] = [
  { value: "NATURAL_DISASTER", label: msg("mobile.cavalry.req.kindNaturalDisaster", "Natural disaster"), emoji: "🌊" },
  { value: "ACCIDENT", label: msg("mobile.cavalry.req.kindAccident", "Accident"), emoji: "🚧" },
  { value: "FIRE", label: msg("mobile.cavalry.req.kindFire", "Fire"), emoji: "🔥" },
  { value: "MEDICAL_EMERGENCY", label: msg("mobile.cavalry.req.kindMedicalEmergency", "Medical emergency"), emoji: "🫀" },
  { value: "ANIMAL_EMERGENCY", label: msg("mobile.cavalry.req.kindAnimalEmergency", "Animal emergency"), emoji: "🐕" },
  { value: "MISSING_PERSON", label: msg("mobile.cavalry.req.kindMissingPerson", "Missing person"), emoji: "🔎" },
  { value: "RESCUE_OPERATION", label: msg("mobile.cavalry.req.kindRescueOperation", "Emergency rescue operation"), emoji: "🛟" },
  { value: "COMMUNITY_SAFETY", label: msg("mobile.cavalry.req.kindCommunitySafety", "Community safety"), emoji: "🛡" },
  { value: "CRIME", label: msg("mobile.cavalry.req.kindCrimeGangs", "Street crime or gangs"), emoji: "🚨" },
  { value: "CORRUPTION", label: msg("mobile.cavalry.req.kindCorruption", "Corruption"), emoji: "⚖" },
  { value: "PUBLIC_UPDATE", label: msg("mobile.cavalry.req.kindPublicUpdate", "Public update"), emoji: "📢" },
  { value: "OTHER", label: msg("mobile.cavalry.req.kindOther", "Other"), emoji: "⚠" },
];

/** The kind list for a section. */
export const kindsFor = (section: L.CavalrySection): readonly { value: AidKind; label: Msg; emoji: string }[] => (section === "RESCUE" ? RESCUE_KINDS : INCIDENT_KINDS);

/** Label and emoji for a request's kind (falls back to "Other" for a kind newer than the app). */
export function kindMeta(section: L.CavalrySection, kind: string): { label: Msg; emoji: string } {
  const list = kindsFor(section);
  return list.find((k) => k.value === kind) ?? list[list.length - 1]!;
}

/** Urgency, lowest first. */
export const URGENCIES: readonly { value: Cv.AidUrgency; label: Msg; color: string }[] = [
  { value: "LOW", label: msg("mobile.cavalry.req.urgencyLow", "Low"), color: statusColors.neutral },
  { value: "MEDIUM", label: msg("mobile.cavalry.req.urgencyMedium", "Medium"), color: statusColors.gold },
  { value: "HIGH", label: msg("mobile.cavalry.req.urgencyHigh", "High"), color: statusColors.warning },
  { value: "CRITICAL", label: msg("mobile.cavalry.req.urgencyCritical", "Critical"), color: statusColors.danger },
];

export const URGENCY: Record<Cv.AidUrgency, { label: Msg; color: string }> = Object.fromEntries(URGENCIES.map((u) => [u.value, { label: u.label, color: u.color }])) as Record<
  Cv.AidUrgency,
  { label: Msg; color: string }
>;

/** A request's status pill. */
export const AID_STATUS: Record<Cv.AidStatus, { label: Msg; color: string }> = {
  PENDING: { label: msg("mobile.cavalry.req.statusPending", "Waiting for a check"), color: statusColors.warning },
  OPEN: { label: msg("mobile.cavalry.req.statusOpen", "Open"), color: statusColors.success },
  IN_PROGRESS: { label: msg("mobile.cavalry.req.statusInProgress", "In progress"), color: statusColors.gold },
  RESOLVED: { label: msg("mobile.cavalry.req.statusResolved", "Resolved"), color: statusColors.success },
  CLOSED: { label: msg("mobile.cavalry.req.statusClosed", "Closed"), color: statusColors.neutral },
  REMOVED: { label: msg("mobile.cavalry.req.statusRemoved", "Taken down"), color: statusColors.danger },
};

/** What the author can move a request to, with a hint for the picker. */
export const AID_STATUS_CHOICES: readonly { value: Cv.AidStatusRequest["status"]; hint: Msg }[] = [
  { value: "OPEN", hint: msg("mobile.cavalry.req.statusOpenHint", "Still needs help.") },
  { value: "IN_PROGRESS", hint: msg("mobile.cavalry.req.statusInProgressHint", "Help is on the way or under way.") },
  { value: "RESOLVED", hint: msg("mobile.cavalry.req.statusResolvedHint", "Sorted. Thank you, everyone.") },
  { value: "CLOSED", hint: msg("mobile.cavalry.req.statusClosedHint", "No longer needed, without being resolved.") },
];

/** The badge on an update: why its author could post it. */
export const UPDATE_ROLE: Record<Cv.AidUpdateRole, { label: Msg; color: string }> = {
  AUTHOR: { label: msg("mobile.cavalry.req.roleAuthor", "Author"), color: statusColors.gold },
  VOLUNTEER: { label: msg("mobile.cavalry.req.roleVolunteer", "Volunteer"), color: statusColors.success },
  RESPONDER: { label: msg("mobile.cavalry.req.roleResponder", "Responder"), color: statusColors.danger },
  ORGANIZATION: { label: msg("mobile.cavalry.req.roleOrganization", "Organisation"), color: statusColors.warning },
  ADMIN: { label: msg("mobile.cavalry.req.roleAdmin", "World We Care team"), color: statusColors.neutral },
};

/** A volunteer's offer, as the author sees it. */
export const VOLUNTEER_STATUS: Record<Cv.AidVolunteerStatus, { label: Msg; color: string }> = {
  OFFERED: { label: msg("mobile.cavalry.req.volOffered", "Offered"), color: statusColors.warning },
  ACCEPTED: { label: msg("mobile.cavalry.req.volAccepted", "Accepted"), color: statusColors.success },
  DECLINED: { label: msg("mobile.cavalry.req.volDeclined", "Declined"), color: statusColors.neutral },
  WITHDRAWN: { label: msg("mobile.cavalry.req.volWithdrawn", "Withdrawn"), color: statusColors.neutral },
};

/** Report reasons for a request, with hints. Same order and words as the website. */
export const AID_REPORT_REASONS: readonly { value: Cv.AidReportReason; label: Msg; hint: Msg }[] = [
  { value: "MISLEADING", label: msg("mobile.cavalry.req.reasonMisleading", "Fake or misleading"), hint: msg("mobile.cavalry.req.reasonMisleadingHint", "The need or incident isn't real, or isn't as described.") },
  { value: "UNSAFE", label: msg("mobile.cavalry.req.reasonUnsafe", "Puts someone in danger"), hint: msg("mobile.cavalry.req.reasonUnsafeHint", "It could lead people into harm, or gives away where someone vulnerable is.") },
  { value: "PRIVACY", label: msg("mobile.cavalry.req.reasonPrivacy", "Shows someone without consent"), hint: msg("mobile.cavalry.req.reasonPrivacyHint", "A photo or details of a person who didn't agree to it.") },
  { value: "SPAM", label: msg("mobile.cavalry.req.reasonSpam", "Spam"), hint: msg("mobile.cavalry.req.reasonSpamHint", "Ads, scams or fundraising for something else.") },
  { value: "OTHER", label: msg("mobile.cavalry.req.reasonOther", "Other"), hint: msg("mobile.cavalry.req.reasonOtherHint", "Something else the team should look at.") },
];

/** List sort chips. */
export const AID_SORTS: readonly { value: "new" | "urgent"; label: Msg }[] = [
  { value: "new", label: msg("mobile.cavalry.req.sortNew", "Newest") },
  { value: "urgent", label: msg("mobile.cavalry.req.sortUrgent", "Most urgent") },
];
