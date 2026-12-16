/**
 * Edge middleware.
 *
 * Two jobs, and neither of them is the real security boundary:
 *
 *   1. /admin/* needs a valid admin cookie.
 *   2. A signed-in member whose email is not confirmed gets sent to
 *      /verify-email instead of wherever they were going.
 *
 * NO DATABASE FROM HERE — edge runtime, no Prisma. So both checks are
 * signature checks on cookies, and both are backed by a real row-level
 * check further in: `getCurrentAdmin()` for the first, and
 * `getCurrentUser()` for the second, which returns null for an
 * unconfirmed account and so shuts every page and API route whether
 * this file runs or not.
 *
 * What this adds is the redirect. Without it an unverified member gets
 * treated as signed out, bounces to /login, and has to work out for
 * themselves why. With it they land on the page that explains.
 *
 * Sessions stay strictly separate: presenting a user cookie to /admin
 * does nothing, and an admin cookie is not a member session.
 */

import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, USER_COOKIE, USER_VERIFIED_COOKIE, verifyToken } from "./lib/session";
import { ADMIN_PATH_HEADER } from "./lib/admin-permissions";

/**
 * Paths a member with an unconfirmed email may still reach.
 *
 * Everything here is either part of getting verified, part of leaving,
 * or something we would show a stranger anyway. Prefix matches, so
 * "/verify" also covers "/verify?token=…".
 *
 * `/api/user/auth` is open as a whole because every endpoint under it
 * is either the way out of this state (resend, refresh-verified,
 * pending-email) or the way out of the account (logout).
 */
const GATE_EXEMPT = [
  "/verify-email",
  "/verify",
  "/verify-email-change",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  // A banned or suspended member's appeal page (their token is the permission).
  "/appeal",
  "/terms",
  "/privacy",
  "/contact",
  // Crisis lines: never put anything between someone and this page.
  "/help",
  "/api/user/auth",
  // Public data, and public means public. The country list is fetched
  // by the signup form, which is itself exempt — gating the data it
  // needs while letting the page render is the worst of both: the form
  // appears, and its country picker is empty with nothing to say why.
  "/api/public",
  // The admin area runs on its own session and its own check above.
  "/admin",
  "/api/admin",
  // Stripe posts here with no cookies at all. Anything that redirects
  // an unverified user would turn a webhook into a 3xx, Stripe would
  // record a delivery failure and retry for three days, and payments
  // would silently never be credited.
  "/api/webhooks",
  // Private documents, opened through a signed five-minute link. The
  // link is the permission (lib/private-files); an admin's browser may
  // also hold an unconfirmed member's cookie, which must not block it.
  "/api/files",
  // iOS universal-link / Android app-link verification files. Apple's
  // and Google's crawlers send no cookies, but a signed-in unconfirmed
  // browser must not be bounced either — these must never redirect.
  "/.well-known",
];

function exempt(pathname: string): boolean {
  return GATE_EXEMPT.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`) || pathname.startsWith(`${p}?`),
  );
}

/**
 * DEV ONLY: CORS for the Expo web build of the mobile app.
 *
 * `npx expo start --web` serves the app from another port (8081), so the
 * browser treats calls to this API as cross-origin and blocks them, and
 * with them the cookie session. Allowed origins come from
 * DEV_CORS_ORIGINS (comma-separated), defaulting to the Expo dev ports.
 * Never active in production. Native iOS/Android builds don't need it.
 */
const DEV_CORS_ORIGINS =
  process.env.NODE_ENV === "production"
    ? []
    : (process.env.DEV_CORS_ORIGINS ?? "http://localhost:8081,http://127.0.0.1:8081")
        .split(",")
        .map((o) => o.trim())
        .filter(Boolean);

function corsOrigin(req: NextRequest): string | null {
  if (!req.nextUrl.pathname.startsWith("/api/")) return null;
  const origin = req.headers.get("origin");
  if (!origin || process.env.NODE_ENV === "production") return null;
  // Any local Expo web port (8081, 8082, …) plus anything in DEV_CORS_ORIGINS.
  const isLocal = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);
  return isLocal || DEV_CORS_ORIGINS.includes(origin) ? origin : null;
}

function withCors(res: NextResponse, origin: string | null): NextResponse {
  if (!origin) return res;
  res.headers.set("Access-Control-Allow-Origin", origin);
  res.headers.set("Access-Control-Allow-Credentials", "true");
  res.headers.set("Vary", "Origin");
  return res;
}

export async function middleware(req: NextRequest) {
  const origin = corsOrigin(req);
  if (origin && req.method === "OPTIONS") {
    const preflight = new NextResponse(null, { status: 204 });
    preflight.headers.set("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    preflight.headers.set(
      "Access-Control-Allow-Headers",
      req.headers.get("access-control-request-headers") ?? "Content-Type, Accept",
    );
    preflight.headers.set("Access-Control-Max-Age", "600");
    return withCors(preflight, origin);
  }
  return withCors(await gate(req), origin);
}

async function gate(req: NextRequest): Promise<NextResponse> {
  const { pathname } = req.nextUrl;

  /* ── 1. admin ──────────────────────────────────────────────── */

  // /admin/login is public — the login form itself needs to render
  // for someone who isn't yet authenticated.
  if (pathname === "/admin/login" || pathname.startsWith("/admin/login/")) {
    return NextResponse.next();
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const token = req.cookies.get(ADMIN_COOKIE.name)?.value;
    // verifyToken is async — SubtleCrypto returns a promise even for
    // synchronous-looking HMAC work in edge runtime.
    const adminId = await verifyToken(ADMIN_COOKIE, token);
    if (!adminId) {
      const url = req.nextUrl.clone();
      url.pathname = "/admin/login";
      // Preserve the intended destination so the login handler can
      // bounce the user back after auth completes.
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
    // Tell the page which path it is, so `guardAdminPage()` can check
    // the admin's roles against it (server components can't read the
    // URL themselves). Set here, it overwrites anything a client sent.
    const headers = new Headers(req.headers);
    headers.set(ADMIN_PATH_HEADER, pathname);
    return NextResponse.next({ request: { headers } });
  }

  /* ── 2. unconfirmed members ────────────────────────────────── */

  if (exempt(pathname)) return NextResponse.next();

  const sessionToken = req.cookies.get(USER_COOKIE.name)?.value;
  // No session at all is not our business here. Pages that need an
  // account send visitors to /login themselves; articles and live
  // broadcasts stay open to read (see "Open to read" on the landing page).
  if (!sessionToken) return NextResponse.next();

  const userId = await verifyToken(USER_COOKIE, sessionToken);
  if (!userId) return NextResponse.next();

  const claim = await verifyToken(
    USER_VERIFIED_COOKIE,
    req.cookies.get(USER_VERIFIED_COOKIE.name)?.value,
  );

  // Must be the SAME id. A claim for somebody else — a leftover from
  // the last person to sign in on this browser — is not a claim for
  // you. A missing claim is treated as unverified, which is why
  // deleting the cookie gains nothing.
  if (claim && claim === userId) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "Confirm your email address first.", needsVerification: true },
      { status: 403 },
    );
  }

  const url = req.nextUrl.clone();
  url.pathname = "/verify-email";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    /*
     * Everything except the things that are not pages: Next's own
     * build output, the favicon, uploaded media, and anything with a
     * static file extension.
     *
     * The cost of running this widely is two HMAC verifications on
     * requests that carry a session cookie and none at all on requests
     * that don't — which is every request from a signed-out visitor
     * and every request for an asset.
     */
    "/((?!_next/static|_next/image|favicon\\.ico|uploads/|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|css|js|map|txt|xml|json|woff|woff2|ttf)$).*)",
  ],
};
