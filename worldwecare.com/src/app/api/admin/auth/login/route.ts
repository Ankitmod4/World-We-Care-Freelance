/**
 * POST /api/admin/auth/login
 *
 * Body: { email, password }
 * On success: sets the wwc-admin-session cookie and returns 200 { ok }
 * Too many attempts: 429 { error, retryAfter } + Retry-After header
 *             (30 per IP and 10 per email per 15 minutes, in memory).
 * On failure: 401 with a generic error message (never distinguish
 *             "no such user" from "wrong password" — that leaks
 *             which emails have accounts).
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { decoyHash, verifyPassword } from "@/lib/password";
import { setAdminCookie } from "@/lib/admin-auth";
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

  // Counted before the password check, so guessing costs attempts either way.
  const ip = clientIp(request);
  const byIp = ip ? rateLimit(`admin-login:ip:${ip}`, IP_LIMIT, WINDOW_MS) : { ok: true, retryAfter: 0 };
  const byEmail = rateLimit(`admin-login:email:${email}`, EMAIL_LIMIT, WINDOW_MS);
  if (!byIp.ok || !byEmail.ok) {
    const retryAfter = Math.max(byIp.retryAfter, byEmail.retryAfter);
    return NextResponse.json(
      { error: "Too many sign-in attempts. Please wait a few minutes and try again.", retryAfter },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    );
  }

  const admin = await prisma.adminUser
    .findUnique({ where: { email } })
    .catch(() => null);

  // Generic error — no user existence leak. Also run the bcrypt
  // compare even when the row is missing so response time doesn't
  // give away whether the email exists (timing side-channel).
  if (!admin || !admin.isActive) {
    // Fake compare against a known hash to keep timings stable.
    // A real hash at the same cost: the old 63-character constant failed
    // instantly, so a missing account answered faster than a real one.
    await verifyPassword(password, await decoyHash());
    return NextResponse.json(
      { error: "Invalid email or password" },
      { status: 401 },
    );
  }

  const ok = await verifyPassword(password, admin.passwordHash);
  if (!ok) {
    return NextResponse.json(
      { error: "Invalid email or password" },
      { status: 401 },
    );
  }

  // Best-effort last-login timestamp. Failure to update shouldn't
  // block the login — the write is analytics, not auth.
  await prisma.adminUser
    .update({ where: { id: admin.id }, data: { lastLoginAt: new Date() } })
    .catch(() => null);

  await setAdminCookie(admin.id);
  return NextResponse.json({ ok: true });
}
