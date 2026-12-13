/** Labels for Cavalry that live outside components. Translate with `t.msg()`. */
import { msg, type Msg } from "@/lib/i18n";
import type { MessagingLive as L } from "@/types/api-types";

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
};
