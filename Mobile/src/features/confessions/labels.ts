/** Labels for the Confession Wall that live outside components. Translate with `t.msg()`. */
import { msg, type Msg } from "@/lib/i18n";
import { statusColors } from "@/theme";
import type { Confessions as Cf } from "@/types/api-types";

/** Wall sort chips, in order. */
export const SORTS: readonly { value: Cf.Sort; label: Msg }[] = [
  { value: "new", label: msg("mobile.confess.sortNew", "New") },
  { value: "top", label: msg("mobile.confess.sortTop", "Top") },
  { value: "discussed", label: msg("mobile.confess.sortDiscussed", "Most discussed") },
];

/** The pill on your own confession while it isn't live. APPROVED has none. */
export const STATUS_PILL: Record<Exclude<Cf.Status, "APPROVED">, { label: Msg; color: string }> = {
  PENDING: { label: msg("mobile.confess.statusPending", "Waiting for a check"), color: statusColors.warning },
  REJECTED: { label: msg("mobile.confess.statusRejected", "Not approved"), color: statusColors.danger },
  REMOVED: { label: msg("mobile.confess.statusRemoved", "Taken down"), color: statusColors.danger },
};
