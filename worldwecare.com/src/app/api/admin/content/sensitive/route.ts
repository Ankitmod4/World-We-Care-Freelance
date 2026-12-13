/**
 * PUT /api/admin/content/sensitive { kind: "post" | "stream" | "aid", id, sensitive, reason? } → { sensitive, sensitiveLocked }
 * A moderator adds (and locks) or removes a content warning. Who may:
 * posts community.posts, broadcasts live.moderate, help requests the
 * section's permission (checked in lib/sensitive). The author is told.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { SensitiveError, setSensitiveAdmin } from "@/lib/sensitive";
import { publicError } from "@/lib/public-error";

export const dynamic = "force-dynamic";

export async function PUT(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const b = ((await request.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
  try {
    return NextResponse.json(await setSensitiveAdmin(auth, b.kind, b.id, b.sensitive, b.reason));
  } catch (err) {
    const status = err instanceof SensitiveError ? err.status : 400;
    return NextResponse.json({ error: publicError(err) }, { status });
  }
}
