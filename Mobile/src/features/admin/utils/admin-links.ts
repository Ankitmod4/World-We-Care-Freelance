import type { Href } from "expo-router";
import { getT } from "@/lib/i18n";
import { areas, statusColors } from "@/theme";
import type { IconName } from "@/ui";
import type { AdminCore } from "@/types/api-types";

/** Money: integer cents → "12.50 USD" / "$12.50". */
export function formatMoney(cents: number, currency = "usd"): string {
  const code = currency.toUpperCase();
  try {
    return new Intl.NumberFormat(getT().locale, { style: "currency", currency: code }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${code}`;
  }
}

/** Admin bell actionUrl (a web admin path) → console screen, when the app has one. */
export function adminRouteFor(actionUrl: string | null): Href | null {
  if (!actionUrl) return null;
  const path = actionUrl.split("?")[0] ?? actionUrl;
  const user = path.match(/^\/admin\/users\/([^/]+)$/);
  if (user?.[1]) return { pathname: "/admin/users/[id]", params: { id: user[1] } };
  if (path.startsWith("/admin/posts/reports")) return "/admin/reports";
  if (path.startsWith("/admin/comment-reports")) return "/admin/comment-reports";
  if (path.startsWith("/admin/posts")) return "/admin/posts";
  const one = path.match(/^\/admin\/(events|campaigns|chatrooms)\/([^/]+)$/);
  if (one?.[1] && one[2] && one[2] !== "categories") {
    const pathname = one[1] === "events" ? "/admin/events/[id]" : one[1] === "campaigns" ? "/admin/campaigns/[id]" : "/admin/chat/[id]";
    return { pathname, params: { id: one[2] } };
  }
  if (path.startsWith("/admin/chatrooms")) return "/admin/chat";
  if (path.startsWith("/admin/events")) return "/admin/events";
  if (path.startsWith("/admin/places")) return actionUrl.includes("reports") ? "/admin/places/reports" : "/admin/places";
  if (path.startsWith("/admin/petitions")) return "/admin/petitions";
  if (path.startsWith("/admin/campaigns")) return "/admin/campaigns";
  if (path.startsWith("/admin/gratitude")) return "/admin/gratitude";
  // Town heroes: the web admin lives at /admin/town-heroes; the console's screens at /admin/heroes.
  // A nomination opens its editor (GET /api/admin/town-heroes/[id] loads it directly).
  if (path.startsWith("/admin/town-heroes/categories")) return { pathname: "/admin/categories/[kind]", params: { kind: "hero" } };
  const hero = path.match(/^\/admin\/(?:town-)?heroes\/([^/]+)$/);
  if (hero?.[1]) return { pathname: "/admin/heroes/[id]", params: { id: decodeURIComponent(hero[1]) } };
  const heroQuery = actionUrl.match(/^\/admin\/(?:town-)?heroes\/?\?(?:.*&)?id=([^&#]+)/);
  if (heroQuery?.[1]) return { pathname: "/admin/heroes/[id]", params: { id: decodeURIComponent(heroQuery[1]) } };
  if (path.startsWith("/admin/town-heroes") || path.startsWith("/admin/heroes")) return "/admin/heroes";
  if (path.startsWith("/admin/users")) return "/admin/users";
  // Groups: the review list (a reported group opens it; take it down from there).
  if (path === "/admin/groups") return "/admin/groups";
  const verification = path.match(/^\/admin\/verifications\/([^/]+)$/);
  if (verification?.[1]) return { pathname: "/admin/verifications/[id]", params: { id: decodeURIComponent(verification[1]) } };
  if (path.startsWith("/admin/verifications")) return "/admin/verifications";
  // The Confession Wall: a confession, its report queue, its categories, the queue.
  if (path.startsWith("/admin/confessions/reports")) return "/admin/confessions/reports";
  if (path.startsWith("/admin/confessions/categories") || path.startsWith("/admin/confession-categories")) return { pathname: "/admin/categories/[kind]", params: { kind: "confession" } };
  const confession = path.match(/^\/admin\/confessions\/([^/]+)$/);
  if (confession?.[1]) return { pathname: "/admin/confessions/[id]", params: { id: decodeURIComponent(confession[1]) } };
  if (path.startsWith("/admin/confessions")) return "/admin/confessions";
  // Cavalry help requests and incident reports: the report queue, one request, the queue.
  if (path.startsWith("/admin/cavalry/reports")) return "/admin/cavalry/reports";
  const aid = path.match(/^\/admin\/cavalry\/(?:requests\/)?([^/]+)$/);
  if (aid?.[1] && aid[1] !== "requests") return { pathname: "/admin/cavalry/[id]", params: { id: decodeURIComponent(aid[1]) } };
  if (path.startsWith("/admin/cavalry")) return "/admin/cavalry";
  // Education: course subjects, one course (/admin/education/courses/<id>), the review queue.
  if (path.startsWith("/admin/education/categories") || path.startsWith("/admin/course-categories")) return { pathname: "/admin/categories/[kind]", params: { kind: "course" } };
  // Teacher profile changes (one teacher's page on the website opens the queue here).
  if (path.startsWith("/admin/education/teachers")) return "/admin/education/teachers";
  const course = path.match(/^\/admin\/education\/courses\/([^/]+)$/);
  if (course?.[1]) return { pathname: "/admin/education/[id]", params: { id: decodeURIComponent(course[1]) } };
  if (path.startsWith("/admin/education")) return "/admin/education";
  // Support tickets (SUPPORT_TICKET notifications): one ticket, the queue.
  const ticket = path.match(/^\/admin\/support\/(?:tickets\/)?([^/]+)$/);
  if (ticket?.[1] && ticket[1] !== "tickets") return { pathname: "/admin/support/[id]", params: { id: decodeURIComponent(ticket[1]) } };
  if (path.startsWith("/admin/support")) return "/admin/support";
  // Unusual activity (SUSPICIOUS_ACTIVITY notifications, members.manage).
  if (path.startsWith("/admin/activity")) return "/admin/activity";
  // Announcements to members (members.announce).
  if (path.startsWith("/admin/announcements")) return "/admin/announcements";
  // The audit log (system.audit).
  if (path.startsWith("/admin/audit-log")) return "/admin/audit-log";
  // Finance reports (finance.donations or finance.payouts).
  if (path.startsWith("/admin/finance")) return "/admin/finance";
  return null;
}

export function adminNotifMeta(type: AdminCore.AdminNotifType): { icon: IconName; color: string } {
  switch (type) {
    case "USER_SIGNED_UP":
    case "USER_EMAIL_VERIFIED":
      return { icon: "person-add-alt", color: areas.social.color };
    case "USER_BANNED":
    case "USER_DELETED":
      return { icon: "block", color: statusColors.danger };
    case "POST_REPORTED":
    case "PLACE_REPORTED":
      return { icon: "flag", color: statusColors.danger };
    case "POST_REMOVED":
      return { icon: "remove-circle-outline", color: statusColors.neutral };
    case "EVENT_PENDING":
      return { icon: "event", color: areas.events.color };
    case "PLACE_PENDING":
      return { icon: "place", color: areas.places.color };
    case "PETITION_PENDING":
      return { icon: "description", color: areas.petitions.color };
    case "CAMPAIGN_PENDING":
      return { icon: "campaign", color: areas.campaigns.color };
    case "CONFESSION_PENDING":
      return { icon: "hourglass-top", color: statusColors.warning };
    case "VERIFICATION_PENDING":
      return { icon: "verified-user", color: statusColors.warning };
    case "CONFESSION_REPORTED":
    case "AID_REQUEST_REPORTED":
      return { icon: "flag", color: statusColors.danger };
    case "AID_REQUEST_PENDING":
      return { icon: "hourglass-top", color: statusColors.warning };
    case "COURSE_PENDING":
      return { icon: "menu-book", color: statusColors.warning };
    case "SUPPORT_TICKET":
      return { icon: "support-agent", color: statusColors.warning };
    case "SUSPICIOUS_ACTIVITY":
      return { icon: "report", color: statusColors.danger };
    case "AID_REQUEST_NEW":
      return { icon: "emergency", color: statusColors.danger };
    case "GROUP_PENDING":
      return { icon: "groups", color: statusColors.warning };
  }
}

/** Member account state for pills (banned > suspended > deactivated > unverified > active). */
export function userState(u: AdminCore.AdminUser): { label: string; color: string } {
  const t = getT();
  if (u.bannedAt) return { label: t("mobile.admin.userState.banned", "Banned"), color: statusColors.danger };
  // The server sends suspendedUntil only while the suspension is in force.
  if (u.suspendedUntil) return { label: t("mobile.admin.security.stateSuspended", "Suspended"), color: statusColors.warning };
  if (!u.isActive) return { label: t("mobile.admin.userState.deactivated", "Deactivated"), color: statusColors.neutral };
  if (!u.emailVerifiedAt) return { label: t("mobile.admin.userState.unverified", "Unverified"), color: statusColors.warning };
  return { label: t("mobile.admin.userState.active", "Active"), color: statusColors.success };
}
