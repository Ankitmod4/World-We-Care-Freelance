/** Labels and colours for support tickets on the admin queue and ticket screens. */
import { msg, type Msg } from "@/lib/i18n";
import { statusColors } from "@/theme";
import type { Support } from "@/types/api-types";

/** Queue chips, in order. */
export const SUPPORT_FILTER: Record<Support.Filter, Msg> = {
  ACTIVE: msg("mobile.admin.support.filterActive", "Active"),
  OPEN: msg("mobile.admin.support.filterOpen", "Needs a reply"),
  WAITING_MEMBER: msg("mobile.admin.support.filterWaiting", "Waiting for member"),
  RESOLVED: msg("mobile.admin.support.filterResolved", "Resolved"),
  CLOSED: msg("mobile.admin.support.filterClosed", "Closed"),
  ALL: msg("mobile.admin.support.filterAll", "All"),
};

export const SUPPORT_FILTERS: readonly Support.Filter[] = ["ACTIVE", "OPEN", "WAITING_MEMBER", "RESOLVED", "CLOSED", "ALL"];

export const SUPPORT_STATUS: Record<Support.Status, { label: Msg; color: string }> = {
  OPEN: { label: msg("mobile.admin.support.statusOpen", "Needs a reply"), color: statusColors.warning },
  WAITING_MEMBER: { label: msg("mobile.admin.support.statusWaiting", "Waiting for member"), color: statusColors.gold },
  RESOLVED: { label: msg("mobile.admin.support.statusResolved", "Resolved"), color: statusColors.success },
  CLOSED: { label: msg("mobile.admin.support.statusClosed", "Closed"), color: statusColors.neutral },
};

export const SUPPORT_STATUSES: readonly Support.Status[] = ["OPEN", "WAITING_MEMBER", "RESOLVED", "CLOSED"];

export const SUPPORT_PRIORITY: Record<Support.Priority, { label: Msg; color: string }> = {
  LOW: { label: msg("mobile.admin.support.priorityLow", "Low"), color: statusColors.neutral },
  NORMAL: { label: msg("mobile.admin.support.priorityNormal", "Normal"), color: statusColors.gold },
  HIGH: { label: msg("mobile.admin.support.priorityHigh", "High"), color: statusColors.warning },
  URGENT: { label: msg("mobile.admin.support.priorityUrgent", "Urgent"), color: statusColors.danger },
};

export const SUPPORT_PRIORITIES: readonly Support.Priority[] = ["URGENT", "HIGH", "NORMAL", "LOW"];

export const SUPPORT_KIND: Record<Support.Kind, { label: Msg; emoji: string }> = {
  SUPPORT: { label: msg("mobile.admin.support.kindSupport", "Help"), emoji: "💬" },
  COMPLAINT: { label: msg("mobile.admin.support.kindComplaint", "Complaint"), emoji: "📣" },
  DISPUTE: { label: msg("mobile.admin.support.kindDispute", "Payment dispute"), emoji: "💳" },
  APPEAL: { label: msg("mobile.admin.support.kindAppeal", "Appeal"), emoji: "⚖️" },
};

export const SUPPORT_TICKET_KINDS: readonly Support.Kind[] = ["SUPPORT", "COMPLAINT", "DISPUTE", "APPEAL"];

export const SUPPORT_CATEGORY: Record<Support.Category, Msg> = {
  ACCOUNT: msg("mobile.admin.support.catAccount", "Account"),
  PAYMENT: msg("mobile.admin.support.catPayment", "Payment"),
  REFUND: msg("mobile.admin.support.catRefund", "Refund"),
  PAYOUT: msg("mobile.admin.support.catPayout", "Payout"),
  COURSE: msg("mobile.admin.support.catCourse", "Course"),
  SAFETY: msg("mobile.admin.support.catSafety", "Safety"),
  CONTENT: msg("mobile.admin.support.catContent", "Content"),
  TECHNICAL: msg("mobile.admin.support.catTechnical", "Technical"),
  OTHER: msg("mobile.admin.support.catOther", "Other"),
  TEACHER: msg("mobile.admin.support.catTeacher", "Teacher"),
};

/** What an appeal or dispute is about; unknown types fall back to humanize(). */
export const SUPPORT_TARGET: Record<string, Msg> = {
  POST: msg("mobile.admin.support.targetPost", "Removed post"),
  CONFESSION: msg("mobile.admin.support.targetConfession", "Removed confession"),
  CONFESSION_BLOCK: msg("mobile.admin.support.targetConfessionBlock", "Confession Wall block"),
  AID_REQUEST: msg("mobile.admin.support.targetAidRequest", "Cavalry request"),
  COURSE: msg("mobile.admin.support.targetCourse", "Course decision"),
  VERIFICATION: msg("mobile.admin.support.targetVerification", "Verification decision"),
  STREAMING: msg("mobile.admin.support.targetStreaming", "Streaming turned off"),
  DONATION: msg("mobile.admin.support.targetDonation", "Payment"),
  TEACHER: msg("mobile.admin.support.targetTeacher", "A teacher"),
};

export const MEMBER_STATE: Record<Support.AdminTicketResponse["member"]["status"], { label: Msg; color: string }> = {
  ACTIVE: { label: msg("mobile.admin.support.memberActive", "Active"), color: statusColors.success },
  DEACTIVATED: { label: msg("mobile.admin.support.memberDeactivated", "Deactivated"), color: statusColors.neutral },
  BANNED: { label: msg("mobile.admin.support.memberBanned", "Banned"), color: statusColors.danger },
};
