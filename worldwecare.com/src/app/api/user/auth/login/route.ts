/**
 * POST /api/user/auth/login — community-side login.
 * Sets the wwc-user-session cookie (distinct from wwc-admin-session).
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { decoyHash, verifyPassword } from "@/lib/password";
import { appealToken } from "@/lib/account-appeal";
import { setUserCookie, setVerifiedCookie } from "@/lib/user-auth";
import { logUserActivity } from "@/lib/user-activity";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { signInMeta } from "@/lib/sign-in-history";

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
  // Stored with every attempt for Settings → Security (device and partly masked address).
  const meta = signInMeta(request);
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
    // Compare against a real hash at the same cost, so the timing of the
    // answer doesn't say whether the email has an account.
    await verifyPassword(password, await decoyHash());
    return NextResponse.json(
      { error: "Invalid email or password" },
      { status: 401 },
    );
  }

  // A ban or suspension is only revealed to someone who knows the password:
  // to anyone else it's the usual "Invalid email or password", so typing an
  // address doesn't say it was banned, or why. With the right password they
  // get the reason and an appeal token (lib/account-appeal), not a session.
  const suspended = !!user.suspendedUntil && user.suspendedUntil > new Date();
  if (user.bannedAt || suspended) {
    const right = await verifyPassword(password, user.passwordHash);
    await logUserActivity({
      meta,
      userId: user.id,
      type: "SIGN_IN_FAILED",
      message: right
        ? `Sign-in blocked — account is ${user.bannedAt ? "banned" : "suspended"}.`
        : "Wrong password.",
    });
    if (!right) return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    const until = suspended ? user.suspendedUntil!.toUTCString().replace(/ GMT$/, " UTC") : null;
    const reason = user.bannedAt ? user.banReason : user.suspendedReason;
    return NextResponse.json(
      {
        error: user.bannedAt
          ? `This account has been banned.${reason ? ` Reason: ${reason}` : ""} You can appeal.`
          : `This account is suspended until ${until}.${reason ? ` Reason: ${reason}` : ""} You can appeal.`,
        code: user.bannedAt ? "ACCOUNT_BANNED" : "ACCOUNT_SUSPENDED",
        reason: reason ?? null,
        suspendedUntil: suspended ? user.suspendedUntil!.toISOString() : null,
        appealToken: appealToken(user.id),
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
      await logUserActivity({ userId: user.id, type: "SIGN_IN_FAILED", message: "Wrong password.", meta });
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { isActive: true, selfDeactivatedAt: null },
    });
    reactivated = true;
  } else if (!user.isActive) {
    await logUserActivity({
      meta,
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
      meta,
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
    meta,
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
