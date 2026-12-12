/** Labels and colours shared by the Confession Wall moderation screens. */
import { msg, type Msg } from "@/lib/i18n";
import { statusColors } from "@/theme";
import type { AdminAction, Confessions as C } from "@/types/api-types";

/** Words the member side uses: waiting, live, not published, taken down. */
export const CONFESSION_STATUS: Record<C.Status, { label: Msg; color: string }> = {
  PENDING: { label: msg("mobile.admin.confess.statusPending", "Waiting"), color: statusColors.warning },
  APPROVED: { label: msg("mobile.admin.confess.statusApproved", "Live"), color: statusColors.success },
  REJECTED: { label: msg("mobile.admin.confess.statusRejected", "Not published"), color: statusColors.neutral },
  REMOVED: { label: msg("mobile.admin.confess.statusRemoved", "Taken down"), color: statusColors.danger },
};

export const CONFESSION_REPORTED = msg("mobile.admin.confess.statusReported", "Reported");

export const HELD_REASON: Record<C.HeldReason, Msg> = {
  WORDS: msg("mobile.admin.confess.heldWords", "Held: banned words"),
  REVIEW: msg("mobile.admin.confess.heldReview", "Held: every confession is reviewed"),
};

export const REPORT_TARGET: Record<C.ReportTarget, Msg> = {
  CONFESSION: msg("mobile.admin.confess.targetConfession", "Confession"),
  COMMENT: msg("mobile.admin.confess.targetComment", "Comment"),
};

/** Where the reported confession or comment stands now. */
export const REPORT_TARGET_STATE: Record<C.ReportTargetState, { label: Msg; color: string }> = {
  LIVE: { label: msg("mobile.admin.confess.stateLive", "Still up"), color: statusColors.warning },
  WAITING: { label: msg("mobile.admin.confess.stateWaiting", "Waiting for review"), color: statusColors.neutral },
  TAKEN_DOWN: { label: msg("mobile.admin.confess.stateTakenDown", "Off the wall"), color: statusColors.neutral },
  DELETED: { label: msg("mobile.admin.confess.stateDeleted", "Deleted"), color: statusColors.neutral },
};

/** History lines; anything else falls back to humanize(). */
export const HISTORY_ACTION: Partial<Record<AdminAction, Msg>> = {
  CONTENT_APPROVED: msg("mobile.admin.confess.historyApproved", "Approved"),
  CONTENT_REJECTED: msg("mobile.admin.confess.historyRejected", "Not published"),
  CONFESSION_REMOVED: msg("mobile.admin.confess.historyRemoved", "Taken down"),
  CONFESSION_RESTORED: msg("mobile.admin.confess.historyRestored", "Restored"),
  CONFESSION_COMMENT_REMOVED: msg("mobile.admin.confess.historyCommentRemoved", "Comment removed"),
  CONFESSION_COMMENT_RESTORED: msg("mobile.admin.confess.historyCommentRestored", "Comment restored"),
  CONFESSION_AUTHOR_REVEALED: msg("mobile.admin.confess.historyRevealed", "Author looked up"),
  CONFESSION_POSTING_BLOCKED: msg("mobile.admin.confess.historyBlocked", "Author blocked from the wall"),
  CONFESSION_POSTING_UNBLOCKED: msg("mobile.admin.confess.historyUnblocked", "Author allowed back on the wall"),
  REPORT_RESOLVED: msg("mobile.admin.confess.historyReportResolved", "Report resolved"),
  REPORT_DISMISSED: msg("mobile.admin.confess.historyReportDismissed", "Report dismissed"),
};
