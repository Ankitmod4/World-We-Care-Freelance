/** Labels for Help & support (the member's side). Translate with `t.msg()`. */
import { msg, type Msg } from "@/lib/i18n";
import { statusColors } from "@/theme";
import type { IconName } from "@/ui";
import type { Support as S } from "@/types/api-types";

/** The same as the server (worldwecare.com/src/lib/support.ts SUPPORT_LIMITS). */
export const SUPPORT_LIMITS = {
  subjectMin: 5,
  subjectMax: 160,
  bodyMin: 10,
  bodyMax: 5000,
  replyMin: 1,
  openTicketsMax: 10,
} as const;

/** What a request is, in the order the composer offers them. */
export const SUPPORT_KINDS: readonly { value: S.Kind; label: Msg; hint: Msg; emoji: string; icon: IconName }[] = [
  {
    value: "SUPPORT",
    label: msg("mobile.support.kindSupport", "Ask for help"),
    hint: msg("mobile.support.kindSupportHint", "A question, or something on the site isn't working for you."),
    emoji: "💬",
    icon: "support-agent",
  },
  {
    value: "COMPLAINT",
    label: msg("mobile.support.kindComplaint", "Make a complaint"),
    hint: msg("mobile.support.kindComplaintHint", "Something or someone here wasn't right, and you want us to know."),
    emoji: "📣",
    icon: "report",
  },
  {
    value: "DISPUTE",
    label: msg("mobile.support.kindDispute", "Payment problem"),
    hint: msg("mobile.support.kindDisputeHint", "A donation, refund, course fee or payout that went wrong."),
    emoji: "💳",
    icon: "payments",
  },
  {
    value: "APPEAL",
    label: msg("mobile.support.kindAppeal", "Appeal a decision"),
    hint: msg("mobile.support.kindAppealHint", "Ask us to look again at something a moderator decided."),
    emoji: "⚖️",
    icon: "how-to-vote",
  },
];

/** Short names for the list and the detail ("Complaint"). */
export const SUPPORT_KIND_SHORT: Record<S.Kind, Msg> = {
  SUPPORT: msg("mobile.support.kindShortSupport", "Help"),
  COMPLAINT: msg("mobile.support.kindShortComplaint", "Complaint"),
  DISPUTE: msg("mobile.support.kindShortDispute", "Payment problem"),
  APPEAL: msg("mobile.support.kindShortAppeal", "Appeal"),
};

/** A kind's emoji and labels (falls back to SUPPORT for a kind newer than the app). */
export function supportKindMeta(kind: string) {
  const k = SUPPORT_KINDS.find((x) => x.value === kind) ?? SUPPORT_KINDS[0]!;
  return { ...k, short: SUPPORT_KIND_SHORT[k.value] };
}

/** Topics for help, complaints and payment problems. */
export const SUPPORT_CATEGORIES: readonly { value: S.Category; label: Msg; emoji: string }[] = [
  { value: "ACCOUNT", label: msg("mobile.support.catAccount", "My account"), emoji: "👤" },
  { value: "PAYMENT", label: msg("mobile.support.catPayment", "A payment"), emoji: "💳" },
  { value: "REFUND", label: msg("mobile.support.catRefund", "A refund"), emoji: "↩️" },
  { value: "PAYOUT", label: msg("mobile.support.catPayout", "Getting paid"), emoji: "💸" },
  { value: "COURSE", label: msg("mobile.support.catCourse", "A course"), emoji: "🎓" },
  { value: "SAFETY", label: msg("mobile.support.catSafety", "Safety"), emoji: "🛡️" },
  { value: "CONTENT", label: msg("mobile.support.catContent", "Something posted"), emoji: "📝" },
  { value: "TECHNICAL", label: msg("mobile.support.catTechnical", "Something's broken"), emoji: "🔧" },
  { value: "OTHER", label: msg("mobile.support.catOther", "Something else"), emoji: "💬" },
];

/** Topics only the Report button on a teacher's page sets (not offered in the composer). */
const OTHER_CATEGORIES: readonly { value: S.Category; label: Msg; emoji: string }[] = [
  { value: "TEACHER", label: msg("mobile.support.catTeacher", "A teacher"), emoji: "🧑‍🏫" },
];

export function categoryMeta(category: string | null): { label: Msg; emoji: string } | null {
  if (!category) return null;
  return SUPPORT_CATEGORIES.find((c) => c.value === category) ?? OTHER_CATEGORIES.find((c) => c.value === category) ?? null;
}

/** A request's status, as the member reads it. */
export const TICKET_STATUS: Record<S.Status, { label: Msg; color: string }> = {
  OPEN: { label: msg("mobile.support.statusOpen", "With our team"), color: statusColors.gold },
  WAITING_MEMBER: { label: msg("mobile.support.statusWaiting", "Waiting for you"), color: statusColors.warning },
  RESOLVED: { label: msg("mobile.support.statusResolved", "Resolved"), color: statusColors.success },
  CLOSED: { label: msg("mobile.support.statusClosed", "Closed"), color: statusColors.neutral },
};

/** What an appeal or a dispute is about. */
export const TARGET_TYPE: Record<S.AppealTarget | "DONATION" | "TEACHER", Msg> = {
  POST: msg("mobile.support.targetPost", "A removed post"),
  CONFESSION: msg("mobile.support.targetConfession", "A removed confession"),
  CONFESSION_BLOCK: msg("mobile.support.targetConfessionBlock", "Confession Wall block"),
  AID_REQUEST: msg("mobile.support.targetAidRequest", "A help request taken down"),
  COURSE: msg("mobile.support.targetCourse", "A course decision"),
  VERIFICATION: msg("mobile.support.targetVerification", "A verification decision"),
  STREAMING: msg("mobile.support.targetStreaming", "Going live turned off"),
  DONATION: msg("mobile.support.targetDonation", "One payment"),
  TEACHER: msg("mobile.support.targetTeacher", "A teacher"),
};

export function targetLabel(type: string | null): Msg | null {
  if (!type) return null;
  return (TARGET_TYPE as Record<string, Msg>)[type] ?? null;
}

/** List filter chips. */
export type TicketScope = "all" | "open" | "done";
export const TICKET_SCOPES: readonly { value: TicketScope; label: Msg }[] = [
  { value: "all", label: msg("mobile.support.scopeAll", "All") },
  { value: "open", label: msg("mobile.support.scopeOpen", "Open") },
  { value: "done", label: msg("mobile.support.scopeDone", "Resolved or closed") },
];

export const isOpenStatus = (s: S.Status) => s === "OPEN" || s === "WAITING_MEMBER";
