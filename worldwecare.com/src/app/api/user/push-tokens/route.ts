/**
 * Device push tokens for the mobile app (Expo push service).
 *
 *   POST   { token, platform: "ios"|"android"|"web" } — register this
 *          device for the signed-in member. Upsert by token: a token
 *          last registered to someone else moves to this member.
 *   DELETE { token } — forget this device for the signed-in member.
 *          The app calls it right before logout.
 *
 * Normal member gate: unconfirmed accounts are stopped by middleware.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { rateLimit } from "@/lib/rate-limit";
import {
  PUSH_PLATFORMS,
  isExpoPushToken,
  registerPushToken,
  unregisterPushToken,
  type PushPlatform,
} from "@/lib/push";

export const dynamic = "force-dynamic";

function isPlatform(v: unknown): v is PushPlatform {
  return typeof v === "string" && (PUSH_PLATFORMS as readonly string[]).includes(v);
}

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;

  const limit = rateLimit(`push-token:${auth.id}`, 30, 10 * 60_000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  const body = (await request.json().catch(() => ({}))) as { token?: unknown; platform?: unknown };
  if (!isExpoPushToken(body.token)) {
    return NextResponse.json({ error: "Invalid push token." }, { status: 400 });
  }
  if (!isPlatform(body.platform)) {
    return NextResponse.json(
      { error: "platform must be one of ios, android, web." },
      { status: 400 },
    );
  }

  await registerPushToken(auth.id, body.token, body.platform);
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;

  const body = (await request.json().catch(() => ({}))) as { token?: unknown };
  if (typeof body.token !== "string" || !body.token || body.token.length > 255) {
    return NextResponse.json({ error: "token is required." }, { status: 400 });
  }
  const removed = await unregisterPushToken(auth.id, body.token);
  return NextResponse.json({ ok: true, removed });
}
