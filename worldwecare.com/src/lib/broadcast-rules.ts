/**
 * Who may broadcast, and who may take donations, in a live category.
 *
 * The rule lives on LiveCategory (broadcastRule, donationsVerifiedOnly)
 * so an admin can tighten or loosen a category without a deploy. The
 * Cavalry sections ship with these defaults (docs/features/cavalry.md):
 *   - Rescue: anyone may stream; only verified responders or rescue
 *     organisations can receive donations on the stream.
 *   - First Responders: only verified responders may stream; same
 *     donation rule.
 */

import type { LiveBroadcastRule, VerificationKind } from "@prisma/client";
import { verifiedKinds } from "./verifications";

export const BROADCAST_RULES: LiveBroadcastRule[] = [
  "ANYONE",
  "VERIFIED",
  "VERIFIED_RESPONDER",
  "VERIFIED_RESPONDER_OR_ORGANIZATION",
  "VERIFIED_ORGANIZATION",
  "VERIFIED_TEACHER",
];

export function isBroadcastRule(v: unknown): v is LiveBroadcastRule {
  return typeof v === "string" && (BROADCAST_RULES as string[]).includes(v);
}

/** True when a member holding `kinds` satisfies `rule`. */
export function ruleAllows(rule: LiveBroadcastRule, kinds: readonly VerificationKind[]): boolean {
  switch (rule) {
    case "ANYONE":
      return true;
    case "VERIFIED":
      return kinds.length > 0;
    case "VERIFIED_RESPONDER":
      return kinds.includes("RESPONDER");
    case "VERIFIED_RESPONDER_OR_ORGANIZATION":
      return kinds.includes("RESPONDER") || kinds.includes("ORGANIZATION");
    case "VERIFIED_ORGANIZATION":
      return kinds.includes("ORGANIZATION");
    case "VERIFIED_TEACHER":
      return kinds.includes("TEACHER");
  }
}

/** The sentence a refused member reads. Points them at the fix. */
export function ruleRefusal(rule: LiveBroadcastRule): string {
  const where = "Apply under Settings → Verification.";
  switch (rule) {
    case "VERIFIED":
      return `Only verified members can go live in this category. ${where}`;
    case "VERIFIED_RESPONDER":
      return `Only verified first responders can go live in this category. ${where}`;
    case "VERIFIED_RESPONDER_OR_ORGANIZATION":
      return `Only verified first responders or rescue organisations can go live in this category. ${where}`;
    case "VERIFIED_ORGANIZATION":
      return `Only verified rescue organisations can go live in this category. ${where}`;
    case "VERIFIED_TEACHER":
      return `Only verified teachers can go live in this category. ${where}`;
    default:
      return "You can't go live in this category.";
  }
}

/**
 * Verified as a first responder or a rescue organisation: what Cavalry
 * rooms and donationsVerifiedOnly streams require.
 */
export function isCavalryVerified(kinds: readonly VerificationKind[]): boolean {
  return kinds.includes("RESPONDER") || kinds.includes("ORGANIZATION");
}

/**
 * Null when `userId` may broadcast under `rule`, else the reason.
 * Pass `kinds` when the caller already has them, to save a query.
 */
export async function whyRuleBlocks(
  userId: string,
  rule: LiveBroadcastRule,
  kinds?: readonly VerificationKind[],
): Promise<string | null> {
  if (rule === "ANYONE") return null;
  const have = kinds ?? (await verifiedKinds(userId));
  return ruleAllows(rule, have) ? null : ruleRefusal(rule);
}
