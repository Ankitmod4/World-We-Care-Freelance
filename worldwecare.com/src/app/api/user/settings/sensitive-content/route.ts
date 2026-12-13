/**
 * GET /api/user/settings/sensitive-content → { pref: "WARN" | "SHOW" | "HIDE" }
 * PUT { pref } → the same. How content with a warning is shown to me:
 * blurred with "tap to view" (WARN, the default), straight away (SHOW),
 * or left out of feeds and lists (HIDE).
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { SensitiveError, getSensitiveSetting, setSensitiveSetting } from "@/lib/sensitive";
import { publicError } from "@/lib/public-error";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json(await getSensitiveSetting(auth.id), { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const b = ((await request.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
  try {
    return NextResponse.json(await setSensitiveSetting(auth.id, b.pref));
  } catch (err) {
    const status = err instanceof SensitiveError ? err.status : 400;
    return NextResponse.json({ error: publicError(err) }, { status });
  }
}
