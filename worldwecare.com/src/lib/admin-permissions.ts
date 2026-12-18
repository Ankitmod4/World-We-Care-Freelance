/**
 * Role-based admin access (requirement section 7): the ONE list of
 * what an admin can be allowed to do, and which API route and admin
 * page needs which permission.
 *
 * ── HOW ACCESS WORKS ──
 *
 *   • A Super Admin (`AdminUser.role === "OWNER"`) can do everything,
 *     including managing the team and the roles. That is never a
 *     permission a role can grant: a role that could edit roles could
 *     give itself everything.
 *   • Everyone else gets the union of the permissions of the roles
 *     they hold. One admin may hold several roles.
 *
 * ── WHERE IT IS ENFORCED ──
 *
 *   • API: `requireAdmin(request)` looks the request's path and method
 *     up in API_RULES below, so all ~200 existing admin route handlers
 *     are covered without each one naming its permission. A path with
 *     no rule is Super-Admin-only, so a new route is closed until
 *     somebody decides who may use it.
 *   • Pages: every admin page calls `guardAdminPage()`, which checks
 *     PAGE_RULES. The sidebar and the settings tabs use the same rules
 *     to hide what you can't open.
 *
 * Pure data and functions, no Prisma: imported by client components
 * (sidebar, role editor) as well as the server.
 */

export const PERMISSION_GROUPS = [
  {
    key: "members",
    label: "Members",
    permissions: [
      { key: "members.view", label: "View members", description: "See member accounts and their activity." },
      {
        key: "members.manage",
        label: "Manage members",
        description: "Edit names, suspend, ban or reactivate members, email them and send password resets.",
      },
      {
        key: "members.suspend",
        label: "Suspend members",
        description: "Suspend a member for a set number of days, with a reason, and lift it. Banning still needs Manage members.",
      },
      {
        key: "members.accounts",
        label: "Change member emails and delete members",
        description: "Change the email address on a member's account, or delete the account.",
      },
      {
        key: "members.announce",
        label: "Send announcements",
        description: "Send a notification to every member, or to teachers, responders, organisations, parents or students.",
      },
    ],
  },
  {
    key: "community",
    label: "Community",
    permissions: [
      {
        key: "community.posts",
        label: "Moderate posts, comments and reports",
        description: "Review the feed, hide posts and comments, handle reports and edit the banned words.",
      },
      { key: "community.purge", label: "Permanently delete posts", description: "Remove a post for good. It can't be undone." },
      { key: "community.chat", label: "Manage chatrooms", description: "Rooms, room categories, members and messages." },
      { key: "community.gratitude", label: "Manage gratitude", description: "Approve gratitude entries and edit their categories." },
      {
        key: "community.groups",
        label: "Manage groups",
        description: "Approve or reject new groups, take groups down or restore them, and edit the group categories.",
      },
      {
        key: "confessions.moderate",
        label: "Moderate confessions",
        description:
          "Review confessions and their comments, handle confession reports, block members from the wall, look up the author of a reported anonymous confession (logged), and edit confession categories and settings.",
      },
    ],
  },
  {
    key: "content",
    label: "Content",
    permissions: [
      { key: "content.articles", label: "Articles", description: "Articles, their categories and comments." },
      { key: "content.events", label: "Events", description: "Events and event categories." },
      { key: "content.petitions", label: "Petitions", description: "Review petitions and edit their categories." },
      { key: "content.campaigns", label: "Campaigns", description: "Campaigns and campaign categories." },
      { key: "content.places", label: "Places", description: "Support-map places and the reports about them." },
      { key: "content.townHeroes", label: "Town Heroes", description: "Nominations and categories." },
      { key: "content.library", label: "Library", description: "Library themes, clips and clip comments." },
      { key: "content.reflections", label: "Daily reflections", description: "Write and schedule daily reflections." },
      {
        key: "content.delete",
        label: "Delete campaigns, places and library themes",
        description: "Without this, the person can edit them but not delete them.",
      },
    ],
  },
  {
    key: "live",
    label: "Live streaming",
    permissions: [
      {
        key: "live.moderate",
        label: "Moderate live streams",
        description: "Watch and end broadcasts, stop members from streaming, edit live categories.",
      },
      { key: "live.settings", label: "Streaming server settings", description: "Change how the streaming server is set up." },
    ],
  },
  {
    key: "rescue",
    label: "Rescue and first responders",
    permissions: [
      {
        key: "rescue.manage",
        label: "Manage rescue",
        description: "Review rescue organisations' verification applications and their documents, and moderate Rescue help requests: the review queue, reports, updates and taking requests down.",
      },
      {
        key: "responders.manage",
        label: "Manage first responders",
        description: "Review first responders' verification applications and their documents, and moderate First Responders incident reports: the review queue, reports, updates and taking incidents down.",
      },
    ],
  },
  {
    key: "education",
    label: "Education",
    permissions: [
      {
        key: "education.manage",
        label: "Manage education",
        description: "Review teachers' verification applications and their documents, review and publish courses, take courses down, and manage the Education subject categories.",
      },
    ],
  },
  {
    key: "finance",
    label: "Money",
    permissions: [
      { key: "finance.donations", label: "Donations and refunds", description: "See donations and refund them." },
      {
        key: "finance.payouts",
        label: "Payouts",
        description: "Review and pay withdrawal requests. This shows members' bank details.",
      },
      {
        key: "finance.credentials",
        label: "Payment settings and Stripe keys",
        description: "Change the Stripe keys, the payout fee and the holding period.",
      },
    ],
  },
  {
    key: "support",
    label: "Customer support",
    permissions: [
      {
        key: "support.manage",
        label: "Support tickets",
        description: "Answer support tickets, complaints, payment disputes and appeals; assign them and set their priority.",
      },
    ],
  },
  {
    key: "system",
    label: "System",
    permissions: [
      {
        key: "system.settings",
        label: "Site settings",
        description: "General, email, storage and cache settings, email templates and the email log.",
      },
      { key: "system.ffmpeg", label: "Install ffmpeg", description: "Install or remove the video converter on the server." },
      { key: "system.audit", label: "See the audit log", description: "Read the record of what every admin did, and when." },
      { key: "system.geography", label: "Geography", description: "Countries, regions, states and sub-regions." },
      { key: "system.translations", label: "Translations", description: "Languages and translated text." },
    ],
  },
] as const satisfies ReadonlyArray<{
  key: string;
  label: string;
  permissions: ReadonlyArray<{ key: string; label: string; description: string; planned?: boolean }>;
}>;

export type AdminPermission = (typeof PERMISSION_GROUPS)[number]["permissions"][number]["key"];

export const ALL_PERMISSIONS: readonly AdminPermission[] = PERMISSION_GROUPS.flatMap((g) =>
  g.permissions.map((p) => p.key),
);

const PERMISSION_SET = new Set<string>(ALL_PERMISSIONS);

export function isPermission(value: unknown): value is AdminPermission {
  return typeof value === "string" && PERMISSION_SET.has(value);
}

/** Keep only known keys, de-duplicated, in catalogue order. */
export function cleanPermissions(values: unknown): AdminPermission[] {
  if (!Array.isArray(values)) return [];
  const wanted = new Set(values.filter(isPermission));
  return ALL_PERMISSIONS.filter((p) => wanted.has(p));
}

/** What the checks below need to know about the signed-in admin. */
export interface AdminAccess {
  isSuperAdmin: boolean;
  permissions: readonly AdminPermission[];
}

/**
 * What a rule asks for:
 *   "any"   — any signed-in admin (the dashboard, uploads, notifications)
 *   "super" — Super Admin only (the team and the roles)
 *   a key   — that permission
 *   a list  — any ONE of those permissions
 */
export type AccessRule = "any" | "super" | AdminPermission | readonly AdminPermission[];

export function allows(access: AdminAccess, rule: AccessRule): boolean {
  if (access.isSuperAdmin) return true;
  if (rule === "any") return true;
  if (rule === "super") return false;
  const list: readonly AdminPermission[] = typeof rule === "string" ? [rule] : rule;
  return list.some((p) => access.permissions.includes(p));
}

export function can(access: AdminAccess | null | undefined, permission: AdminPermission): boolean {
  return !!access && allows(access, permission);
}

// ── Route and page rules ───────────────────────────────────────────

/** Request header the middleware sets to the admin page's path. */
export const ADMIN_PATH_HEADER = "x-wwc-admin-path";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

interface PathRule {
  prefix: string;
  rule: AccessRule;
  /** Only for these methods. A rule without methods covers the rest. */
  methods?: readonly Method[];
}

const WRITE: readonly Method[] = ["POST", "PUT", "PATCH", "DELETE"];

/**
 * Who can open the support queue at all. support.manage sees everything;
 * the others only what ticketScope (src/lib/support.ts) gives their area.
 */
export const SUPPORT_SCOPED: readonly AdminPermission[] = [
  "support.manage",
  "finance.donations",
  "community.posts",
  "confessions.moderate",
  "education.manage",
  "rescue.manage",
  "responders.manage",
  "live.moderate",
  "members.accounts",
];

/** Teams a support ticket can be escalated to (stored as the permission key). */
export const ESCALATION_TEAMS: ReadonlyArray<{ key: AdminPermission; label: string }> = [
  { key: "finance.donations", label: "Finance" },
  { key: "education.manage", label: "Education" },
  { key: "rescue.manage", label: "Rescue" },
  { key: "responders.manage", label: "First Responders" },
  { key: "community.posts", label: "Community moderators" },
  { key: "confessions.moderate", label: "Confession moderators" },
  { key: "live.moderate", label: "Live streaming" },
  { key: "members.accounts", label: "Account changes (email, deletion)" },
];

/**
 * API rules. The most specific prefix wins; at the same prefix, a rule
 * that names the method wins over one that doesn't.
 */
export const API_RULES: readonly PathRule[] = [
  // Anyone on the team: their own session, the home screen, their
  // notifications, and the shared upload and place-picker helpers the
  // content forms use.
  { prefix: "/api/admin/auth", rule: "any" },
  { prefix: "/api/admin/dashboard", rule: "any" },
  // Each section is limited to the admin's own areas (src/lib/platform-stats.ts).
  { prefix: "/api/admin/statistics", rule: "any" },
  { prefix: "/api/admin/notifications", rule: "any" },
  { prefix: "/api/admin/upload", rule: "any" },
  { prefix: "/api/admin/geography/options", rule: "any" },

  // The team and the roles. Editing your own name and email is allowed
  // to everyone; the route itself refuses anything more (role changes,
  // other people) unless you are a Super Admin.
  { prefix: "/api/admin/admins", rule: "super" },
  { prefix: "/api/admin/admins", rule: "any", methods: ["PUT"] },
  { prefix: "/api/admin/roles", rule: "super" },
  { prefix: "/api/admin/audit-log", rule: "system.audit" },

  // Members
  { prefix: "/api/admin/users", rule: "members.view", methods: ["GET"] },
  { prefix: "/api/admin/users", rule: "members.manage" },
  { prefix: "/api/admin/users", rule: "members.accounts", methods: ["DELETE"] },
  // Suspending and lifting it; the route keeps ban and the rest for members.manage.
  { prefix: "/api/admin/users/*/status", rule: ["members.manage", "members.suspend"], methods: ["POST"] },

  // Community
  // Content warnings: the exact permission per kind is checked in lib/sensitive.
  { prefix: "/api/admin/content/sensitive", rule: ["community.posts", "live.moderate", "rescue.manage", "responders.manage"] },
  { prefix: "/api/admin/activity", rule: "members.manage" },
  { prefix: "/api/admin/posts", rule: "community.posts" },
  { prefix: "/api/admin/posts", rule: "community.purge", methods: ["DELETE"] },
  // Broadcast reports are also for the live, Rescue and First Responders
  // teams, class chat reports for education, group reports for the group
  // team; the routes then limit each to its kinds (comment-reports reportKindsFor).
  { prefix: "/api/admin/comment-reports", rule: ["community.posts", "live.moderate", "rescue.manage", "responders.manage", "education.manage", "community.groups"] },
  { prefix: "/api/admin/banned-words", rule: "community.posts" },
  { prefix: "/api/admin/chat", rule: "community.chat" },
  { prefix: "/api/admin/gratitude", rule: "community.gratitude" },
  { prefix: "/api/admin/gratitude-categories", rule: "community.gratitude" },
  { prefix: "/api/admin/groups", rule: "community.groups" },
  { prefix: "/api/admin/group-categories", rule: "community.groups" },
  { prefix: "/api/admin/confessions", rule: "confessions.moderate" },
  { prefix: "/api/admin/confession-categories", rule: "confessions.moderate" },

  // Content
  { prefix: "/api/admin/articles", rule: "content.articles" },
  { prefix: "/api/admin/article-categories", rule: "content.articles" },
  { prefix: "/api/admin/article-comments", rule: "content.articles" },
  { prefix: "/api/admin/events", rule: "content.events" },
  { prefix: "/api/admin/event-categories", rule: "content.events" },
  { prefix: "/api/admin/petitions", rule: "content.petitions" },
  { prefix: "/api/admin/petition-categories", rule: "content.petitions" },
  { prefix: "/api/admin/campaigns", rule: "content.campaigns" },
  { prefix: "/api/admin/campaign-categories", rule: "content.campaigns" },
  { prefix: "/api/admin/places", rule: "content.places" },
  { prefix: "/api/admin/town-heroes", rule: "content.townHeroes" },
  { prefix: "/api/admin/town-hero-categories", rule: "content.townHeroes" },
  { prefix: "/api/admin/library", rule: "content.library" },
  { prefix: "/api/admin/daily-reflections", rule: "content.reflections" },

  // Verification (responders, teachers, rescue organisations). Each
  // route also checks the application's own kind: an Education Admin
  // sees teachers only.
  { prefix: "/api/admin/verifications", rule: ["responders.manage", "education.manage", "rescue.manage"] },
  // Rescue and First Responders admins manage their own section's live
  // categories (who may broadcast in them); src/lib/live-categories checks the section.
  { prefix: "/api/admin/live-categories", rule: ["live.moderate", "rescue.manage", "responders.manage"] },
  // Cavalry requests: each section is checked again in src/lib/aid-admin.ts.
  { prefix: "/api/admin/cavalry", rule: ["rescue.manage", "responders.manage"] },
  // Education: course review and subject categories.
  { prefix: "/api/admin/education", rule: "education.manage" },
  // Support: other teams see their own complaints, appeals and what's
  // escalated to them (src/lib/support.ts ticketScope).
  { prefix: "/api/admin/support", rule: SUPPORT_SCOPED },
  { prefix: "/api/admin/announcements", rule: "members.announce" },
  // Finance reports and CSV exports.
  { prefix: "/api/admin/finance", rule: ["finance.donations", "finance.payouts"] },
  { prefix: "/api/admin/course-categories", rule: "education.manage" },

  // Live
  { prefix: "/api/admin/live", rule: "live.moderate" },
  { prefix: "/api/admin/live-categories", rule: "live.moderate" },
  { prefix: "/api/admin/settings/stream", rule: ["live.moderate", "live.settings"], methods: ["GET"] },
  { prefix: "/api/admin/settings/stream", rule: "live.settings" },

  // Money
  { prefix: "/api/admin/donations", rule: "finance.donations" },
  { prefix: "/api/admin/payouts", rule: "finance.payouts" },
  {
    prefix: "/api/admin/payments/settings",
    rule: ["finance.donations", "finance.payouts", "finance.credentials"],
    methods: ["GET"],
  },
  { prefix: "/api/admin/payments", rule: "finance.credentials" },

  // System
  { prefix: "/api/admin/settings", rule: "system.settings" },
  { prefix: "/api/admin/email-templates", rule: "system.settings" },
  // Reading the templates is part of emailing a member (Send an email).
  { prefix: "/api/admin/email-templates", rule: ["system.settings", "members.manage"], methods: ["GET"] },
  { prefix: "/api/admin/email-logs", rule: "system.settings" },
  { prefix: "/api/admin/ffmpeg", rule: ["system.settings", "system.ffmpeg"], methods: ["GET"] },
  { prefix: "/api/admin/ffmpeg", rule: "system.ffmpeg", methods: WRITE },
  { prefix: "/api/admin/geography", rule: "system.geography" },
  { prefix: "/api/admin/translations", rule: "system.translations" },
];

/** Admin page rules — same matching as API_RULES (GET only). */
export const PAGE_RULES: readonly PathRule[] = [
  { prefix: "/admin/admins", rule: "super" },
  { prefix: "/admin/roles", rule: "super" },
  { prefix: "/admin/audit-log", rule: "system.audit" },
  { prefix: "/admin/statistics", rule: "any" },
  { prefix: "/admin/users", rule: "members.view" },
  { prefix: "/admin/posts", rule: "community.posts" },
  { prefix: "/admin/comment-reports", rule: ["community.posts", "live.moderate", "rescue.manage", "responders.manage", "education.manage", "community.groups"] },
  { prefix: "/admin/banned-words", rule: "community.posts" },
  { prefix: "/admin/chatrooms", rule: "community.chat" },
  { prefix: "/admin/gratitude", rule: "community.gratitude" },
  { prefix: "/admin/groups", rule: "community.groups" },
  { prefix: "/admin/confessions", rule: "confessions.moderate" },
  { prefix: "/admin/articles", rule: "content.articles" },
  { prefix: "/admin/events", rule: "content.events" },
  { prefix: "/admin/petitions", rule: "content.petitions" },
  { prefix: "/admin/campaigns", rule: "content.campaigns" },
  { prefix: "/admin/places", rule: "content.places" },
  { prefix: "/admin/town-heroes", rule: "content.townHeroes" },
  { prefix: "/admin/library", rule: "content.library" },
  { prefix: "/admin/daily-reflections", rule: "content.reflections" },
  { prefix: "/admin/live", rule: "live.moderate" },
  { prefix: "/admin/live/categories", rule: ["live.moderate", "rescue.manage", "responders.manage"] },
  { prefix: "/admin/verifications", rule: ["responders.manage", "education.manage", "rescue.manage"] },
  { prefix: "/admin/cavalry", rule: ["rescue.manage", "responders.manage"] },
  { prefix: "/admin/education", rule: "education.manage" },
  { prefix: "/admin/activity", rule: "members.manage" },
  { prefix: "/admin/support", rule: SUPPORT_SCOPED },
  { prefix: "/admin/announcements", rule: "members.announce" },
  { prefix: "/admin/finance", rule: ["finance.donations", "finance.payouts"] },
  { prefix: "/admin/donations", rule: "finance.donations" },
  { prefix: "/admin/payouts", rule: "finance.payouts" },
  { prefix: "/admin/geography", rule: "system.geography" },
  { prefix: "/admin/translations", rule: "system.translations" },
  { prefix: "/admin/settings", rule: "system.settings" },
  { prefix: "/admin/settings/streaming", rule: ["live.moderate", "live.settings"] },
  { prefix: "/admin/settings/payments", rule: ["finance.donations", "finance.payouts", "finance.credentials"] },
  { prefix: "/admin/settings/payouts", rule: ["finance.payouts", "finance.credentials"] },
  { prefix: "/admin/settings/ffmpeg", rule: ["system.settings", "system.ffmpeg"] },
];

/** A "*" segment in a prefix matches any one segment, e.g. users, then *, then status. */
function under(prefix: string, path: string): boolean {
  if (!prefix.includes("*")) return path === prefix || path.startsWith(prefix + "/");
  const want = prefix.split("/");
  const got = path.split("/");
  if (got.length < want.length) return false;
  return want.every((seg, i) => seg === "*" ? got[i] !== "" : seg === got[i]);
}

function match(rules: readonly PathRule[], path: string, method: string): AccessRule | undefined {
  let best: PathRule | undefined;
  for (const r of rules) {
    if (!under(r.prefix, path)) continue;
    if (r.methods && !r.methods.includes(method as Method)) continue;
    if (
      !best ||
      r.prefix.length > best.prefix.length ||
      (r.prefix.length === best.prefix.length && !!r.methods && !best.methods)
    ) {
      best = r;
    }
  }
  return best?.rule;
}

/** The rule for an admin API call. Unknown paths are Super-Admin-only. */
export function apiRule(path: string, method: string): AccessRule {
  return match(API_RULES, path, method.toUpperCase()) ?? "super";
}

/** The rule for an admin page. The dashboard is open to the whole team. */
export function pageRule(path: string): AccessRule {
  const clean = path.replace(/\/+$/, "") || "/";
  if (clean === "/admin") return "any";
  return match(PAGE_RULES, clean, "GET") ?? "super";
}

export function canOpenPage(access: AdminAccess | null | undefined, path: string): boolean {
  return !!access && allows(access, pageRule(path));
}

// ── Built-in roles ─────────────────────────────────────────────────

/**
 * The roles from requirement section 7, as created by the migration
 * `20261213000000_admin_roles`. Kept here too so the role editor can
 * offer "reset to the original" and the docs have one place to point
 * at. Super Admin isn't here: it's a switch on the account, not a role.
 */
export const BUILT_IN_ROLES: ReadonlyArray<{
  id: string;
  name: string;
  description: string;
  permissions: readonly AdminPermission[];
}> = [
  {
    id: "role_community_moderator",
    name: "Community Moderator",
    description: "Community rooms, posts, comments, reports and member complaints.",
    permissions: ["members.view", "members.manage", "community.posts", "community.chat", "community.gratitude", "community.groups"],
  },
  {
    id: "role_confession_moderator",
    name: "Confession Moderator",
    description: "Confessions, their comments, reports and categories, and suspending repeat offenders.",
    permissions: ["members.view", "members.suspend", "confessions.moderate"],
  },
  {
    id: "role_rescue_admin",
    name: "Rescue Admin",
    description: "Rescue requests, organisations, volunteers, rescue updates, Rescue live categories and volunteer groups.",
    permissions: ["members.view", "rescue.manage", "community.groups"],
  },
  {
    id: "role_first_responders_admin",
    name: "First Responders Admin",
    description: "Responder applications, credentials, emergency reports, responder live categories, complaints and suspending accounts.",
    permissions: ["members.view", "members.suspend", "responders.manage"],
  },
  {
    id: "role_education_admin",
    name: "Education Admin",
    description: "Teachers, students, courses, course categories and course complaints, and suspending accounts.",
    permissions: ["members.view", "members.suspend", "education.manage"],
  },
  {
    id: "role_finance_admin",
    name: "Finance Admin",
    description: "Donations, refunds, payouts and financial reports.",
    permissions: ["members.view", "finance.donations", "finance.payouts"],
  },
  {
    id: "role_live_moderator",
    name: "Live Streaming Moderator",
    description: "Active broadcasts, reported streams, streaming bans and categories.",
    permissions: ["members.view", "live.moderate"],
  },
  {
    id: "role_support_admin",
    name: "Customer Support Admin",
    description: "Support tickets, complaints, disputes and account problems.",
    permissions: ["members.view", "members.manage", "support.manage"],
  },
  {
    id: "role_general_admin",
    name: "General Admin",
    description:
      "Everything except the team, permanent deletes, the Stripe keys and ffmpeg. Given to every account that was an Admin before roles existed.",
    permissions: ALL_PERMISSIONS.filter(
      (p) => p !== "community.purge" && p !== "finance.credentials" && p !== "system.ffmpeg",
    ),
  },
  {
    id: "role_general_moderator",
    name: "General Moderator",
    description:
      "All moderation and content work, without money, settings, deleting or member emails. Given to every account that was a Moderator before roles existed.",
    permissions: ALL_PERMISSIONS.filter(
      (p) =>
        ![
          "members.accounts",
          "community.purge",
          "content.delete",
          "live.settings",
          "finance.donations",
          "finance.payouts",
          "finance.credentials",
          "system.settings",
          "system.ffmpeg",
        ].includes(p),
    ),
  },
];
