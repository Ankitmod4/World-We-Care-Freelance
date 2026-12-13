/**
 * POST /api/user/auth/login — community-side login.
 * Sets the wwc-user-session cookie (distinct from wwc-admin-session).
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { setUserCookie, setVerifiedCookie } from "@/lib/user-auth";
import { logUserActivity } from "@/lib/user-activity";
import { clientIp, rateLimit } from "@/lib/rate-limit";

/** Brute-force guard: per connection and per account, in memory (per server). */
const IP_LIMIT = 30;
const EMAIL_LIMIT = 10;
const WINDOW_MS = 15 * 60 * 1000;

export async function POST(request: NextRequest) {
  let body: { email?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password) {
    return NextResponse.json(
      { error: "Email and password are required" },
      { status: 400 },
    );
  }

  const ip = clientIp(request);
  const byIp = ip ? rateLimit(`login:ip:${ip}`, IP_LIMIT, WINDOW_MS) : { ok: true, retryAfter: 0 };
  const byEmail = rateLimit(`login:email:${email}`, EMAIL_LIMIT, WINDOW_MS);
  if (!byIp.ok || !byEmail.ok) {
    const retryAfter = Math.max(byIp.retryAfter, byEmail.retryAfter);
    return NextResponse.json(
      { error: "Too many sign-in attempts. Please wait a few minutes and try again.", retryAfter },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    );
  }

  const user = await prisma.user.findUnique({ where: { email } }).catch(() => null);
  if (!user) {
    // Constant-time compare against a fake hash — same trick as
    // admin-login so response timing doesn't leak account existence.
    await verifyPassword(
      password,
      "$2a$10$abcdefghijklmnopqrstuv0000000000000000000000000000000000",
    );
    return NextResponse.json(
      { error: "Invalid email or password" },
      { status: 401 },
    );
  }

  // Distinguish banned vs deactivated vs bad-password so the admin
  // action leaves the user with a clear message, not a generic
  // "invalid credentials". Order matters: check ban FIRST so a
  // banned user's bad password doesn't reveal password status.
  if (user.bannedAt) {
    await logUserActivity({
      userId: user.id,
      type: "SIGN_IN_FAILED",
      message: "Sign-in blocked — account is banned.",
    });
    return NextResponse.json(
      { error: "This account has been banned. Contact support if you believe this is a mistake." },
      { status: 403 },
    );
  }
  // A time-limited suspension: say until when, and why. Checked before
  // the password for the same reason as a ban.
  if (user.suspendedUntil && user.suspendedUntil > new Date()) {
    await logUserActivity({ userId: user.id, type: "SIGN_IN_FAILED", message: "Sign-in blocked — account is suspended." });
    const until = user.suspendedUntil.toUTCString().replace(/ GMT$/, " UTC");
    return NextResponse.json(
      {
        error: `This account is suspended until ${until}.${user.suspendedReason ? ` Reason: ${user.suspendedReason}` : ""} Contact support if you believe this is a mistake.`,
        suspendedUntil: user.suspendedUntil.toISOString(),
      },
      { status: 403 },
    );
  }
  // Deactivated by the member themselves: the right password switches
  // the account back on ("deactivate" promises it's reversible). The
  // password is checked first, so this reveals nothing to a stranger.
  let reactivated = false;
  if (!user.isActive && user.selfDeactivatedAt) {
    if (!(await verifyPassword(password, user.passwordHash))) {
      await logUserActivity({ userId: user.id, type: "SIGN_IN_FAILED", message: "Wrong password." });
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { isActive: true, selfDeactivatedAt: null },
    });
    reactivated = true;
  } else if (!user.isActive) {
    await logUserActivity({
      userId: user.id,
      type: "SIGN_IN_FAILED",
      message: "Sign-in blocked — account is deactivated.",
    });
    return NextResponse.json(
      { error: "This account has been deactivated." },
      { status: 403 },
    );
  }

  const ok = reactivated || (await verifyPassword(password, user.passwordHash));
  if (!ok) {
    await logUserActivity({
      userId: user.id,
      type: "SIGN_IN_FAILED",
      message: "Wrong password.",
    });
    return NextResponse.json(
      { error: "Invalid email or password" },
      { status: 401 },
    );
  }

  await prisma.user
    .update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })
    .catch(() => null);
  await logUserActivity({
    userId: user.id,
    type: "SIGNED_IN",
    message: reactivated ? "Signed in and switched the account back on." : "Signed in.",
  });

  await setUserCookie(user.id);
  // Mint the middleware's claim here, where a cookie write is legal.
  // An unconfirmed account gets no claim and meets the gate on the
  // next page it asks for.
  if (user.emailVerifiedAt) await setVerifiedCookie(user.id);
  return NextResponse.json({ ok: true });
}
