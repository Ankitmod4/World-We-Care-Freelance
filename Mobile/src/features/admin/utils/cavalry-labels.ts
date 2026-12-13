/** Labels and colours for Cavalry (Rescue and First Responders) on the admin live screens. */
import { msg, type Msg } from "@/lib/i18n";
import { statusColors } from "@/theme";
import type { MessagingLive as ML, Verification } from "@/types/api-types";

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
};

export const BROADCAST_RULES: readonly ML.LiveBroadcastRule[] = ["ANYONE", "VERIFIED", "VERIFIED_RESPONDER", "VERIFIED_RESPONDER_OR_ORGANIZATION", "VERIFIED_ORGANIZATION"];

/** The owner badges on the stream list. Teachers get none here: only responders and organisations count for Cavalry. */
export const OWNER_VERIFIED: Partial<Record<Verification.Kind, { label: Msg; emoji: string }>> = {
  RESPONDER: { label: msg("mobile.admin.cavalry.verifiedResponder", "Verified responder"), emoji: "🚑" },
  ORGANIZATION: { label: msg("mobile.admin.cavalry.verifiedOrganisation", "Verified organisation"), emoji: "🏛️" },
};
