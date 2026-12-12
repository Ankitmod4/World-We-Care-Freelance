/** POST — pull a broadcast off air. */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { endStream } from "@/lib/live-streams";
import { publicError } from "@/lib/public-error";
import { logAdminAction } from "@/lib/admin-action-log";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const b = (await request.json().catch(() => ({}))) as { reason?: unknown };
  try {
    const reason = typeof b.reason === "string" ? b.reason : undefined;
    await endStream(id, "ADMIN", reason);
    const stream = await prisma.liveStream.findUnique({
      where: { id },
      select: { ownerUserId: true, title: true },
    });
    await logAdminAction({
      adminId: auth.id,
      action: "LIVE_STREAM_ENDED",
      targetUserId: stream?.ownerUserId ?? null,
      reason,
      meta: { streamId: id, title: stream?.title ?? null },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: publicError(err, "Couldn't end that.") },
      { status: 400 },
    );
  }
}
