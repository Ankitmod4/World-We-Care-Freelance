/**
 * The words the admin live pages use for Cavalry (Rescue and First
 * Responders): sections, broadcast rules and the verified badges.
 *
 * LITERAL t() CALLS: the string extractor only finds keys it can read
 * in the source, so every key here is spelled out in full.
 *
 * Types mirror docs/api-types.ts (MessagingLive.CavalrySection,
 * MessagingLive.LiveBroadcastRule, Verification.Kind).
 */

import type { TFunction } from "@/lib/i18n-core";

export type CavalrySection = "RESCUE" | "FIRST_RESPONDERS";
export type LiveBroadcastRule =
  | "ANYONE"
  | "VERIFIED"
  | "VERIFIED_RESPONDER"
  | "VERIFIED_RESPONDER_OR_ORGANIZATION"
  | "VERIFIED_ORGANIZATION"
  | "VERIFIED_TEACHER";
export type VerificationKind = "RESPONDER" | "TEACHER" | "ORGANIZATION";

export const CAVALRY_SECTIONS: CavalrySection[] = ["RESCUE", "FIRST_RESPONDERS"];
export const BROADCAST_RULES: LiveBroadcastRule[] = [
  "ANYONE",
  "VERIFIED",
  "VERIFIED_RESPONDER",
  "VERIFIED_RESPONDER_OR_ORGANIZATION",
  "VERIFIED_ORGANIZATION",
  "VERIFIED_TEACHER",
];
export const SAFETY_NOTICE_MAX = 1000;

/** Badge colours, in the tones the admin lists already use. */
export const SECTION_TONE: Record<CavalrySection, string> = {
  RESCUE: "bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)]",
  FIRST_RESPONDERS: "bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]",
};
export const VERIFIED_TONE = "bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand-ink)]";

export function cavalryLabels(t: TFunction) {
  const sections: Record<CavalrySection, string> = {
    RESCUE: t("admin.cavalry.section.rescue", "Rescue"),
    FIRST_RESPONDERS: t("admin.cavalry.section.firstResponders", "First Responders"),
  };

  /** Full sentence for the "Who can go live" picker. */
  const rules: Record<LiveBroadcastRule, string> = {
    ANYONE: t("admin.cavalry.rule.anyone", "Anyone"),
    VERIFIED: t("admin.cavalry.rule.verified", "Any verified member (responder, teacher or organisation)"),
    VERIFIED_RESPONDER: t("admin.cavalry.rule.responder", "Verified first responders only"),
    VERIFIED_RESPONDER_OR_ORGANIZATION: t(
      "admin.cavalry.rule.responderOrOrg",
      "Verified first responders or rescue organisations",
    ),
    VERIFIED_ORGANIZATION: t("admin.cavalry.rule.organization", "Verified rescue organisations only"),
    VERIFIED_TEACHER: t("admin.cavalry.rule.teacher", "Verified teachers only"),
  };

  /** Short form for the list badge. ANYONE is never shown. */
  const ruleShort: Record<LiveBroadcastRule, string> = {
    ANYONE: rules.ANYONE,
    VERIFIED: t("admin.cavalry.ruleShort.verified", "Verified members only"),
    VERIFIED_RESPONDER: t("admin.cavalry.ruleShort.responder", "Verified responders only"),
    VERIFIED_RESPONDER_OR_ORGANIZATION: t(
      "admin.cavalry.ruleShort.responderOrOrg",
      "Verified responders or organisations",
    ),
    VERIFIED_ORGANIZATION: t("admin.cavalry.ruleShort.organization", "Verified organisations only"),
    VERIFIED_TEACHER: t("admin.cavalry.ruleShort.teacher", "Verified teachers only"),
  };

  return {
    sections,
    rules,
    ruleShort,
    verifiedDonations: t("admin.cavalry.verifiedDonations", "Verified donations"),
    verifiedResponder: t("admin.cavalry.verifiedResponder", "Verified responder"),
    verifiedOrganization: t("admin.cavalry.verifiedOrganization", "Verified organisation"),
  };
}
