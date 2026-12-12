/**
 * POST — stop one member going live, or let them again.
 *
 * Blocking ends whatever they have running; a block that leaves the
 * current broadcast on air is not a block.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { setCanStream } from "@/lib/live-streams";
import { publicError } from "@/lib/public-error";
import { logAdminAction } from "@/lib/admin-action-log";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { userId } = await params;
  const b = (await request.json().catch(() => ({}))) as { allowed?: unknown };
  // A missing or mistyped flag must not silently block someone.
  if (typeof b.allowed !== "boolean") {
    return NextResponse.json({ error: "Say allowed: true or false." }, { status: 400 });
  }
  try {
    const result = await setCanStream(userId, b.allowed);
    await logAdminAction({
      adminId: auth.id,
      action: "STREAMING_PERMISSION_CHANGED",
      targetUserId: userId,
      meta: { allowed: b.allowed },
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: publicError(err, "Couldn't change that.") },
      { status: 400 },
    );
  }
}
