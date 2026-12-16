/**
 * POST /api/user/settings/security/sign-out-others — sign out of every
 * other device.
 *
 * Same mechanism as a password change: stamping `sessionsValidFrom`
 * revokes every session cookie issued before now, on phones and browsers
 * alike (and closes their live connections, lib/stream-guard). The device
 * asking gets a fresh cookie straight away, so it stays signed in.
 *
 * → { ok: true }
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser, setUserCookie } from "@/lib/user-auth";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  await prisma.user.update({ where: { id: auth.id }, data: { sessionsValidFrom: new Date() } });
  // Minted after the cut-off, so this device survives it.
  await setUserCookie(auth.id);
  return NextResponse.json({ ok: true });
}
