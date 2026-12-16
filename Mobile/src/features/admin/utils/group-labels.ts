/**
 * Words and colours for group review (community.groups), matching the
 * website's Admin → Groups: Waiting, Live, Rejected, Taken down.
 */
import { msg, type Msg } from "@/lib/i18n";
import { statusColors } from "@/theme";
import type { AdminContent as AC } from "@/types/api-types";

export const GROUP_STATUS: Record<AC.AdminGroupStatus, { label: Msg; color: string }> = {
  PENDING: { label: msg("mobile.admin.groups.statusPending", "Waiting"), color: statusColors.warning },
  APPROVED: { label: msg("mobile.admin.groups.statusApproved", "Live"), color: statusColors.success },
  REJECTED: { label: msg("mobile.admin.groups.statusRejected", "Rejected"), color: statusColors.danger },
  REMOVED: { label: msg("mobile.admin.groups.statusRemoved", "Taken down"), color: statusColors.neutral },
};

export const GROUP_DECISION: Record<AC.AdminGroupDecision, Msg> = {
  approve: msg("mobile.admin.groups.approve", "Approve"),
  reject: msg("mobile.admin.groups.reject", "Reject"),
  remove: msg("mobile.admin.groups.remove", "Take down"),
  restore: msg("mobile.admin.groups.restore", "Restore"),
};

export const GROUP_ROLE: Record<AC.AdminGroupDetail["team"][number]["role"], Msg> = {
  OWNER: msg("mobile.admin.groups.roleOwner", "Creator"),
  MODERATOR: msg("mobile.admin.groups.roleModerator", "Moderator"),
};
