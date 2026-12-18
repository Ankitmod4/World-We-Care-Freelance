/**
 * What the signed-in admin may do (role-based access, requirement 7).
 *
 * The server decides: GET /api/admin/auth/me sends `isSuperAdmin` and the
 * `permissions` the admin's roles allow (keys from the website's
 * src/lib/admin-permissions.ts). The app only hides what the server would
 * refuse, so nobody is offered a button that ends in a 403.
 *
 * The names below are the app's own; each maps to the server rule it
 * mirrors. "super" means Super Admin only (the team and the roles).
 */
import { getT, msg } from "@/lib/i18n";
import type { AdminCore } from "@/types/api-types";

export type AdminRole = AdminCore.AdminRole;

type ServerRule = "super" | string | readonly string[];

const RULES = {
  /** Invite, edit, delete admins; create and edit roles. */
  manageTeam: "super",
  /** DELETE /api/admin/posts/[id] (permanent purge). */
  purgePost: "community.purge",
  /** Anything with money in it: the payment settings screen, the money tiles. */
  money: ["finance.donations", "finance.payouts", "finance.credentials"],
  /** Saving / testing the Stripe keys and payout settings. */
  paymentCredentials: "finance.credentials",
  /** Installing / removing the managed ffmpeg. */
  ffmpeg: "system.ffmpeg",
  /** Changing the streaming server settings. */
  streamSettings: "live.settings",
  /** Deleting campaigns, places and library themes. */
  deleteContent: "content.delete",
  /** Site, email, storage and cache settings, email templates and logs, removing translation strings. */
  siteSettings: "system.settings",
  /** Changing a member's email, deleting a member, manual reset links. */
  memberAccounts: "members.accounts",
  /** The audit log: every admin action (Super Admins and General Admins). */
  auditLog: "system.audit",

  // Areas — which screens are open at all.
  members: "members.view",
  manageMembers: "members.manage",
  /** Suspending (and lifting it) without the rest of member management. */
  suspendMembers: ["members.manage", "members.suspend"],
  posts: "community.posts",
  chat: "community.chat",
  gratitude: "community.gratitude",
  /** Group review and group categories. */
  groups: "community.groups",
  confessions: "confessions.moderate",
  articles: "content.articles",
  events: "content.events",
  petitions: "content.petitions",
  campaigns: "content.campaigns",
  places: "content.places",
  heroes: "content.townHeroes",
  library: "content.library",
  reflections: "content.reflections",
  /** The verification queue (any of the three kinds; the server shows only the kinds you review). */
  verifications: ["responders.manage", "education.manage", "rescue.manage"],
  /** Cavalry help requests and incident reports (the server shows only the sections you moderate). */
  cavalry: ["rescue.manage", "responders.manage"],
  /** Education: course review and course categories. */
  education: "education.manage",
  /** Support tickets: support.manage sees every ticket; other teams their own complaints, appeals and escalations. */
  support: ["support.manage", "finance.donations", "community.posts", "confessions.moderate", "education.manage", "rescue.manage", "responders.manage", "live.moderate", "members.accounts"],
  /** Every kind of ticket (not just payment disputes). */
  supportAll: "support.manage",
  /** Sending an announcement to members (all, or one audience). */
  announcements: "members.announce",
  live: "live.moderate",
  /** Live categories: all of them, or (Rescue / First Responders admins) their own section's. */
  liveCategories: ["live.moderate", "rescue.manage", "responders.manage"],
  rescue: "rescue.manage",
  responders: "responders.manage",
  /** Reported broadcasts and live chat (the shared report queue, limited to those). */
  liveReports: ["community.posts", "live.moderate", "rescue.manage", "responders.manage"],
  /** Reported class chat messages (the shared report queue, limited to those). */
  classReports: ["community.posts", "education.manage"],
  /** Reported groups (the shared report queue, limited to those). */
  groupReports: ["community.posts", "community.groups"],
  liveSettingsView: ["live.moderate", "live.settings"],
  donations: "finance.donations",
  payouts: "finance.payouts",
  /** Finance reports: money in, refunds, payouts and the platform's income. */
  finance: ["finance.donations", "finance.payouts"],
  /** Platform statistics: open to every area; the server returns only the admin's own areas. */
  statistics: [
    "members.view",
    "community.posts",
    "confessions.moderate",
    "rescue.manage",
    "responders.manage",
    "live.moderate",
    "education.manage",
    "finance.donations",
    "finance.payouts",
    "support.manage",
  ],
  geography: "system.geography",
  translations: "system.translations",
  media: ["system.settings", "system.ffmpeg"],
  /** The Settings hub: open when any of its rows is. */
  settingsHub: [
    "system.settings",
    "system.ffmpeg",
    "system.translations",
    "live.moderate",
    "live.settings",
    "finance.donations",
    "finance.payouts",
    "finance.credentials",
  ],
} as const satisfies Record<string, ServerRule>;

export type AdminPermission = keyof typeof RULES;

type Access = Pick<AdminCore.AdminMeResponse["admin"], "role"> &
  Partial<Pick<AdminCore.AdminMeResponse["admin"], "isSuperAdmin" | "permissions">>;

/** Unknown admin (not loaded yet) → false, so nothing privileged flashes up. */
export function adminCan(admin: Access | null | undefined, perm: AdminPermission): boolean {
  if (!admin) return false;
  const rule: ServerRule = RULES[perm];
  // A server from before roles sends no permission list: fall back to the
  // old split (an owner may do anything, anyone else what isn't owner-only).
  if (admin.permissions === undefined) {
    return admin.role === "OWNER" || rule !== "super";
  }
  if (admin.isSuperAdmin) return true;
  if (rule === "super") return false;
  const list = typeof rule === "string" ? [rule] : rule;
  return list.some((p) => admin.permissions!.includes(p));
}

const SUPER_MSG = msg("mobile.admin.role.superAdmin", "Super Admin");
const NO_ROLE_MSG = msg("mobile.admin.role.none", "No role");

/** "Super Admin", or the admin's role names, for headers and lists. */
export function accessLabel(admin: { isSuperAdmin?: boolean; role: AdminRole; roles?: { name: string }[] }): string {
  const t = getT();
  if (admin.isSuperAdmin ?? admin.role === "OWNER") return t.msg(SUPER_MSG);
  const names = (admin.roles ?? []).map((r) => r.name);
  return names.length ? names.join(", ") : t.msg(NO_ROLE_MSG);
}
