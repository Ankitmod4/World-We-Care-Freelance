/**
 * What each admin role may do — mirrors the gates in admin-core.md
 * (module overview + endpoint table) and admin-content.md. The server still
 * enforces every one of these; the app only hides or disables what it would
 * refuse, so a moderator isn't offered buttons that end in a 403.
 */
import type { AdminCore } from "@/types/api-types";

export type AdminRole = AdminCore.AdminRole;

export type AdminPermission =
  /** Invite, delete, reset password, (de)activate or change the role of other admins. */
  | "manageTeam"
  /** DELETE /api/admin/posts/[id] (permanent purge). */
  | "purgePost"
  /** Payouts, donations ledger, viewing payment settings (requireMoneyAdmin). */
  | "money"
  /** Saving / testing the Stripe credentials (requireMoneyAdmin "owner"). */
  | "paymentCredentials"
  /** Installing / removing the managed ffmpeg. */
  | "ffmpeg"
  /** PUT /api/admin/settings/stream. */
  | "streamSettings"
  /** DELETE campaigns, places and library themes (MODERATOR → 403). */
  | "deleteContent";

const RULES: Record<AdminPermission, readonly AdminRole[]> = {
  manageTeam: ["OWNER"],
  purgePost: ["OWNER"],
  money: ["OWNER", "ADMIN"],
  paymentCredentials: ["OWNER"],
  ffmpeg: ["OWNER"],
  streamSettings: ["OWNER", "ADMIN"],
  deleteContent: ["OWNER", "ADMIN"],
};

/** Unknown role (not loaded yet) → false, so nothing privileged flashes up. */
export function adminCan(role: AdminRole | null | undefined, perm: AdminPermission): boolean {
  return !!role && RULES[perm].includes(role);
}

export const ROLE_LABEL: Record<AdminRole, string> = { OWNER: "Owner", ADMIN: "Admin", MODERATOR: "Moderator" };
