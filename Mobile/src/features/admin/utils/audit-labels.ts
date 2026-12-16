/**
 * Labels for admin audit-log actions (AdminAction in api-types). Used by the
 * audit log screen and a member's "Admin actions" feed. A value the app
 * doesn't know yet (a newer server) falls back to the humanized value.
 */
import { getT, msg, type Msg } from "@/lib/i18n";
import { statusColors } from "@/theme";
import type { AdminAction } from "@/types/api-types";

export const ADMIN_ACTION: Record<AdminAction, Msg> = {
  USER_UPDATED: msg("mobile.admin.security.action.userUpdated", "Member updated"),
  USER_ACTIVATED: msg("mobile.admin.security.action.userActivated", "Member reactivated"),
  USER_DEACTIVATED: msg("mobile.admin.security.action.userDeactivated", "Member deactivated"),
  USER_BANNED: msg("mobile.admin.security.action.userBanned", "Member banned"),
  USER_UNBANNED: msg("mobile.admin.security.action.userUnbanned", "Member unbanned"),
  USER_SUSPENDED: msg("mobile.admin.security.action.userSuspended", "Member suspended"),
  USER_UNSUSPENDED: msg("mobile.admin.security.action.userUnsuspended", "Suspension ended"),
  USER_DELETED: msg("mobile.admin.security.action.userDeleted", "Member deleted"),
  USER_PASSWORD_RESET_SENT: msg("mobile.admin.security.action.userPasswordResetSent", "Password reset sent"),
  USER_EMAIL_SENT: msg("mobile.admin.security.action.userEmailSent", "Email sent to member"),
  USER_CREATED: msg("mobile.admin.security.action.userCreated", "Member created"),
  POST_REMOVED: msg("mobile.admin.security.action.postRemoved", "Post removed"),
  POST_RESTORED: msg("mobile.admin.security.action.postRestored", "Post restored"),
  POST_FEATURED: msg("mobile.admin.security.action.postFeatured", "Post featured"),
  POST_UNFEATURED: msg("mobile.admin.security.action.postUnfeatured", "Post unfeatured"),
  COMMENT_REMOVED: msg("mobile.admin.security.action.commentRemoved", "Comment removed"),
  COMMENT_RESTORED: msg("mobile.admin.security.action.commentRestored", "Comment restored"),
  REPORT_RESOLVED: msg("mobile.admin.security.action.reportResolved", "Report resolved"),
  REPORT_DISMISSED: msg("mobile.admin.security.action.reportDismissed", "Report dismissed"),
  PAYOUT_APPROVED: msg("mobile.admin.security.action.payoutApproved", "Payout approved"),
  PAYOUT_PAID: msg("mobile.admin.security.action.payoutPaid", "Payout marked paid"),
  PAYOUT_REJECTED: msg("mobile.admin.security.action.payoutRejected", "Payout rejected"),
  PAYOUT_REVERSED: msg("mobile.admin.security.action.payoutReversed", "Payout reversed"),
  PAYOUT_DETAILS_VIEWED: msg("mobile.admin.security.action.payoutDetailsViewed", "Bank details viewed"),
  PAYMENT_SETTINGS_UPDATED: msg("mobile.admin.security.action.paymentSettingsUpdated", "Payment settings changed"),
  DONATION_REFUNDED: msg("mobile.admin.security.action.donationRefunded", "Donation refunded"),
  LIVE_STREAM_ENDED: msg("mobile.admin.security.action.liveStreamEnded", "Live stream ended"),
  STREAMING_PERMISSION_CHANGED: msg("mobile.admin.security.action.streamingPermissionChanged", "Streaming access changed"),
  CHAT_MESSAGE_MODERATED: msg("mobile.admin.security.action.chatMessageModerated", "Chat message moderated"),
  CHAT_MESSAGE_DELETED: msg("mobile.admin.security.action.chatMessageDeleted", "Chat message deleted"),
  CONTENT_APPROVED: msg("mobile.admin.security.action.contentApproved", "Content approved"),
  CONTENT_REJECTED: msg("mobile.admin.security.action.contentRejected", "Content rejected"),
  SETTINGS_UPDATED: msg("mobile.admin.security.action.settingsUpdated", "Settings changed"),
  ADMIN_ROLE_CREATED: msg("mobile.admin.security.action.adminRoleCreated", "Role created"),
  ADMIN_ROLE_UPDATED: msg("mobile.admin.security.action.adminRoleUpdated", "Role changed"),
  ADMIN_ROLE_DELETED: msg("mobile.admin.security.action.adminRoleDeleted", "Role deleted"),
  ADMIN_ACCESS_CHANGED: msg("mobile.admin.security.action.adminAccessChanged", "Admin access changed"),
  VERIFICATION_APPROVED: msg("mobile.admin.security.action.verificationApproved", "Verification approved"),
  VERIFICATION_REJECTED: msg("mobile.admin.security.action.verificationRejected", "Verification rejected"),
  VERIFICATION_INFO_REQUESTED: msg("mobile.admin.security.action.verificationInfoRequested", "More information requested"),
  VERIFICATION_SUSPENDED: msg("mobile.admin.security.action.verificationSuspended", "Verification suspended"),
  VERIFICATION_REINSTATED: msg("mobile.admin.security.action.verificationReinstated", "Verification reinstated"),
  VERIFICATION_DOCUMENT_VIEWED: msg("mobile.admin.security.action.verificationDocumentViewed", "Verification document viewed"),
  CONFESSION_REMOVED: msg("mobile.admin.security.action.confessionRemoved", "Confession removed"),
  CONFESSION_RESTORED: msg("mobile.admin.security.action.confessionRestored", "Confession restored"),
  CONFESSION_COMMENT_REMOVED: msg("mobile.admin.security.action.confessionCommentRemoved", "Confession comment removed"),
  CONFESSION_COMMENT_RESTORED: msg("mobile.admin.security.action.confessionCommentRestored", "Confession comment restored"),
  CONFESSION_AUTHOR_REVEALED: msg("mobile.admin.security.action.confessionAuthorRevealed", "Confession author revealed"),
  CONFESSION_POSTING_BLOCKED: msg("mobile.admin.security.action.confessionPostingBlocked", "Blocked from confessing"),
  CONFESSION_POSTING_UNBLOCKED: msg("mobile.admin.security.action.confessionPostingUnblocked", "Allowed to confess again"),
  AID_REQUEST_APPROVED: msg("mobile.admin.security.action.aidRequestApproved", "Cavalry request approved"),
  AID_REQUEST_REMOVED: msg("mobile.admin.security.action.aidRequestRemoved", "Cavalry request removed"),
  AID_REQUEST_RESTORED: msg("mobile.admin.security.action.aidRequestRestored", "Cavalry request restored"),
  AID_REQUEST_STATUS_CHANGED: msg("mobile.admin.security.action.aidRequestStatusChanged", "Cavalry request status changed"),
  AID_UPDATE_REMOVED: msg("mobile.admin.security.action.aidUpdateRemoved", "Cavalry update removed"),
  AID_REPORT_CLOSED: msg("mobile.admin.security.action.aidReportClosed", "Cavalry report closed"),
  COURSE_APPROVED: msg("mobile.admin.security.action.courseApproved", "Course approved"),
  COURSE_REJECTED: msg("mobile.admin.security.action.courseRejected", "Course rejected"),
  COURSE_REMOVED: msg("mobile.admin.security.action.courseRemoved", "Course removed"),
  COURSE_RESTORED: msg("mobile.admin.security.action.courseRestored", "Course restored"),
  COURSE_MATERIAL_REMOVED: msg("mobile.admin.security.action.courseMaterialRemoved", "Course material removed"),
  CONTENT_MARKED_SENSITIVE: msg("mobile.admin.security.action.contentMarkedSensitive", "Content warning added"),
  CONTENT_UNMARKED_SENSITIVE: msg("mobile.admin.security.action.contentUnmarkedSensitive", "Content warning removed"),
  ACTIVITY_REVIEWED: msg("mobile.admin.security.action.activityReviewed", "Reviewed unusual activity"),
  SUPPORT_TICKET_UPDATED: msg("mobile.admin.security.action.supportTicketUpdated", "Support ticket updated"),
  ANNOUNCEMENT_SENT: msg("mobile.admin.security.action.announcementSent", "Announcement sent"),
  VERIFICATION_UPDATE_APPROVED: msg("mobile.admin.security.action.verificationUpdateApproved", "Verification update approved"),
  VERIFICATION_UPDATE_REJECTED: msg("mobile.admin.security.action.verificationUpdateRejected", "Verification update turned down"),
  ADMIN_CHANGE: msg("mobile.admin.security.action.adminChange", "Change"),
  COURSE_REVIEW_HIDDEN: msg("mobile.admin.security.action.courseReviewHidden", "Course review hidden"),
  COURSE_REVIEW_RESTORED: msg("mobile.admin.security.action.courseReviewRestored", "Course review restored"),
  GROUP_APPROVED: msg("mobile.admin.security.action.groupApproved", "Group approved"),
  GROUP_REJECTED: msg("mobile.admin.security.action.groupRejected", "Group rejected"),
  GROUP_REMOVED: msg("mobile.admin.security.action.groupRemoved", "Group taken down"),
  GROUP_RESTORED: msg("mobile.admin.security.action.groupRestored", "Group restored"),
  TEACHER_PROFILE_REVIEWED: msg("mobile.admin.security.action.teacherProfileReviewed", "Teacher profile change looked at"),
  TEACHER_PROFILE_REVERTED: msg("mobile.admin.security.action.teacherProfileReverted", "Teacher profile put back"),
};

/** "USER_SUSPENDED" → "Member suspended" (translated); unknown values are humanized. */
export function adminActionLabel(action: string): string {
  const known = (ADMIN_ACTION as Record<string, Msg | undefined>)[action];
  if (known) return getT().msg(known);
  const s = action.replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Pill colour for an action: removals, bans and rejections red; restores and approvals green. */
export function adminActionColor(action: string): string {
  // Whole words after "_", so UNBANNED isn't read as BANNED or DEACTIVATED as ACTIVATED.
  if (/(?:^|_)(UNBANNED|UNSUSPENDED|ACTIVATED|RESTORED|APPROVED|REINSTATED|UNBLOCKED|RESOLVED|PAID)$/.test(action)) return statusColors.success;
  if (/(?:^|_)(BANNED|SUSPENDED|DELETED|REMOVED|REJECTED|REVERSED|DEACTIVATED|BLOCKED|REVEALED)$/.test(action)) return statusColors.danger;
  if (/(?:^|_)VIEWED$/.test(action)) return statusColors.warning;
  return statusColors.neutral;
}
