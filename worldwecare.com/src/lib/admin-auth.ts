/**
 * Admin session helpers. Read + verify the admin cookie, hydrate the
 * AdminUser row, and short-circuit inactive accounts.
 *
 * Kept SEPARATE from user-auth so nothing in the frontend layer can
 * accidentally elevate a user session to admin. The two libraries
 * import the same `session.ts` primitives but pass in the admin
 * cookie config and never overlap.
 */

import { noteAdminChange } from "./admin-change-log";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "./db";
import { ADMIN_COOKIE, cookieOptions, issueToken, verifyTokenDetailed } from "./session";
import {
  ADMIN_PATH_HEADER,
  allows,
  apiRule,
  pageRule,
  cleanPermissions,
  type AccessRule,
  type AdminAccess,
  type AdminPermission,
} from "./admin-permissions";

/** Public shape returned from getCurrentAdmin — never includes the
 *  password hash so a stray console.log can't leak it. */
export interface AdminSession extends AdminAccess {
  id: string;
  email: string;
  displayName: string;
  /** OWNER is the Super Admin. ADMIN and MODERATOR no longer mean
   *  anything on their own: access comes from `roles` (see
   *  admin-permissions.ts). Kept for older app builds that read it. */
  role: "OWNER" | "ADMIN" | "MODERATOR";
  roles: { id: string; name: string }[];
}
/** Set the admin cookie (call after a successful login). */
export async function setAdminCookie(adminId: string): Promise<void> {
  const store = await cookies();
  const token = await issueToken(ADMIN_COOKIE, adminId);
  store.set(ADMIN_COOKIE.name, token, cookieOptions());
}

/** Clear the admin cookie (call on logout). */
export async function clearAdminCookie(): Promise<void> {
  const store = await cookies();
  store.set(ADMIN_COOKIE.name, "", { ...cookieOptions(), maxAge: 0 });
}

/** Read the cookie, verify signature + age, load the row. Returns
 *  null when the visitor isn't authenticated (no cookie, bad
 *  signature, expired, deleted account, deactivated account). Never
 *  throws — callers can treat null as "not signed in". */
export async function getCurrentAdmin(): Promise<AdminSession | null> {
  const store = await cookies();
  const token = store.get(ADMIN_COOKIE.name)?.value;
  const verified = await verifyTokenDetailed(ADMIN_COOKIE, token);
  if (!verified) return null;

  const row = await prisma.adminUser
    .findUnique({
      where: { id: verified.subjectId },
      select: {
        id: true,
        email: true,
        displayName: true,
        role: true,
        isActive: true,
        sessionsValidFrom: true,
        teamRoles: {
          select: { role: { select: { id: true, name: true, permissions: true } } },
          orderBy: { role: { name: "asc" } },
        },
      },
    })
    .catch(() => null);
  if (!row || !row.isActive) return null;
  // Revocation, as for members (see getSessionUser in user-auth):
  // a cookie minted before the cut-off no longer counts.
  if (row.sessionsValidFrom && verified.issuedAt < row.sessionsValidFrom.getTime()) {
    return null;
  }
  const isSuperAdmin = row.role === "OWNER";
  const roles = row.teamRoles.map((a) => a.role);
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    role: row.role,
    roles: roles.map((r) => ({ id: r.id, name: r.name })),
    isSuperAdmin,
    // The union of every role held. A Super Admin can do everything
    // whatever their roles say, so the list is moot for them.
    permissions: cleanPermissions(roles.flatMap((r) => (Array.isArray(r.permissions) ? r.permissions : []))),
  };
}

function forbidden(message: string): NextResponse {
  return NextResponse.json({ error: message }, { status: 403 });
}

const NO_ACCESS = "Your admin role doesn't include this. Ask a Super Admin for access.";

/** Does this admin have the permission? (Super Admins always do.) */
export function hasPermission(auth: AdminAccess, permission: AdminPermission): boolean {
  return allows(auth, permission);
}

/**
 * Super-Admin-only gate (the team and the roles).
 *
 * The admin-management routes once relied on `requireAdmin` alone, so
 * any moderator could make themselves an owner. Role changes are the
 * one thing a role can never grant, or a role could give itself
 * everything. Returns a 403 to return from the handler, or null.
 */
export function requireOwner(auth: AdminSession): NextResponse | null {
  if (auth.isSuperAdmin) return null;
  return forbidden("Only a Super Admin can manage admin accounts and roles.");
}

/**
 * The money routes. Their path rules (donations, payouts, payment
 * settings) are already checked by `requireAdmin`; `level: "owner"` is
 * the stricter gate on the Stripe keys and payout settings, which can
 * redirect every future donation.
 */
export async function requireMoneyAdmin(
  request: NextRequest,
  level: "admin" | "owner" = "admin",
): Promise<AdminSession | NextResponse> {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  if (level === "owner" && !allows(auth, "finance.credentials")) {
    return forbidden("Your role can't change the payment settings. Ask a Super Admin.");
  }
  return auth;
}

/**
 * `requireAdmin`, plus one specific permission — for an action inside a
 * route that needs more than the route itself (changing a member's
 * email inside the member edit, deleting a campaign, …).
 */
export async function requirePermission(
  request: NextRequest,
  permission: AdminPermission | readonly AdminPermission[],
  message = NO_ACCESS,
): Promise<AdminSession | NextResponse> {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  if (!allows(auth, permission as AccessRule)) return forbidden(message);
  return auth;
}

/**
 * Route handler helper. Returns either the session (proceed), a 401
 * (signed out) or a 403 (the admin's roles don't cover this route).
 *
 * The 403 is decided by the request's path and method, looked up in
 * `API_RULES` (admin-permissions.ts), so every admin route is covered
 * without naming its permission. A path with no rule is Super-Admin-
 * only, so a newly added route stays shut until it is given one.
 */
export async function requireAdmin(
  request: NextRequest,
): Promise<AdminSession | NextResponse> {
  const session = await getCurrentAdmin();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const path = new URL(request.url).pathname;
  if (!allows(session, apiRule(path, request.method))) return forbidden(NO_ACCESS);
  // Audit trail for changes that have no log entry of their own.
  if (request.method !== "GET" && request.method !== "HEAD") noteAdminChange(session.id, path, request.method);
  return session;
}

/**
 * First line of every admin page. Signed out → the login page; signed
 * in but the page isn't covered by the admin's roles (PAGE_RULES) →
 * the dashboard, which says why. Returns the session.
 *
 * Fails closed: with no path header (the middleware didn't run) the
 * page is treated as Super-Admin-only.
 */
export async function guardAdminPage(): Promise<AdminSession> {
  const session = await getCurrentAdmin();
  if (!session) redirect("/admin/login");
  const path = (await headers()).get(ADMIN_PATH_HEADER) ?? "";
  if (!allows(session, pageRule(path))) redirect("/admin?denied=1");
  return session;
}
