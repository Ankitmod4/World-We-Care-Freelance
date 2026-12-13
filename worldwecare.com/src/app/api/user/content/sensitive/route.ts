/**
 * PUT /api/user/content/sensitive { kind: "post" | "stream" | "aid", id, sensitive } → { sensitive, sensitiveLocked }
 * The author adds or removes the content warning on their own post,
 * broadcast or help request. A warning a moderator added can't be removed (403).
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { SensitiveError, setOwnSensitive } from "@/lib/sensitive";
import { publicError } from "@/lib/public-error";

export const dynamic = "force-dynamic";

export async function PUT(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const b = ((await request.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
  try {
    return NextResponse.json(await setOwnSensitive(auth.id, b.kind, b.id, b.sensitive));
  } catch (err) {
    const status = err instanceof SensitiveError ? err.status : 400;
    return NextResponse.json({ error: publicError(err) }, { status });
  }
}
