/**
 * POST /api/admin/activity/[id] { action: "review" | "reopen", note? } → { ok: true }
 * "Reviewed" closes the flag until the member's score goes higher; it's in the audit log.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { ActivityError, reviewActivityFlag } from "@/lib/activity-monitor";
import { publicError } from "@/lib/public-error";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const b = ((await request.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
  try {
    return NextResponse.json(await reviewActivityFlag(auth, (await params).id, b.action, b.note));
  } catch (err) {
    return NextResponse.json({ error: publicError(err) }, { status: err instanceof ActivityError ? err.status : 400 });
  }
}
