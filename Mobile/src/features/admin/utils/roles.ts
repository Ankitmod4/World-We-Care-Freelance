/**
 * What each admin role may do — mirrors the gates in admin-core.md
 * (module overview + endpoint table) and admin-content.md. The server still
 * enforces every one of these; the app only hides or disables what it would
 * refuse, so a moderator isn't offered buttons that end in a 403.
 */
import { getT, msg } from "@/lib/i18n";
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
  | "deleteContent"
  /** Site, email, storage and cache settings, and the email templates (MODERATOR → 403). */
  | "siteSettings"
  /** Changing a member's email or deleting the member (MODERATOR → 403). */
  | "memberAccounts";

const RULES: Record<AdminPermission, readonly AdminRole[]> = {
  manageTeam: ["OWNER"],
  purgePost: ["OWNER"],
  money: ["OWNER", "ADMIN"],
  paymentCredentials: ["OWNER"],
  ffmpeg: ["OWNER"],
  streamSettings: ["OWNER", "ADMIN"],
  deleteContent: ["OWNER", "ADMIN"],
  siteSettings: ["OWNER", "ADMIN"],
  memberAccounts: ["OWNER", "ADMIN"],
};

/** Unknown role (not loaded yet) → false, so nothing privileged flashes up. */
export function adminCan(role: AdminRole | null | undefined, perm: AdminPermission): boolean {
  return !!role && RULES[perm].includes(role);
}

const ROLE_MSG = {
  OWNER: msg("mobile.admin.role.owner", "Owner"),
  ADMIN: msg("mobile.admin.role.admin", "Admin"),
  MODERATOR: msg("mobile.admin.role.moderator", "Moderator"),
} as const;

/** Role → label in the app language (getters translate at read time; see docs/i18n.md). */
export const ROLE_LABEL: Readonly<Record<AdminRole, string>> = {
  get OWNER() {
    return getT().msg(ROLE_MSG.OWNER);
  },
  get ADMIN() {
    return getT().msg(ROLE_MSG.ADMIN);
  },
  get MODERATOR() {
    return getT().msg(ROLE_MSG.MODERATOR);
  },
};
