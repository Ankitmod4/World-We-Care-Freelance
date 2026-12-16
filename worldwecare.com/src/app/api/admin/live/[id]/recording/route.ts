/** DELETE — take an ended broadcast's recording away from everyone (live.moderate). */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { withdrawRecording } from "@/lib/live-streams";
import { logAdminAction } from "@/lib/admin-action-log";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const b = (await request.json().catch(() => ({}))) as { reason?: unknown };
  const reason = typeof b.reason === "string" && b.reason.trim() ? b.reason.trim().slice(0, 2000) : null;
  const stream = await prisma.liveStream.findUnique({ where: { id }, select: { ownerUserId: true, title: true, status: true } });
  if (!stream) return NextResponse.json({ error: "That broadcast doesn't exist." }, { status: 404 });
  if (stream.status !== "ENDED") return NextResponse.json({ error: "End the broadcast first." }, { status: 409 });
  const removed = await withdrawRecording(id);
  if (removed) {
    await logAdminAction({
      adminId: auth.id,
      action: "LIVE_STREAM_ENDED",
      targetUserId: stream.ownerUserId,
      reason,
      meta: { streamId: id, title: stream.title, recordingRemoved: true },
    });
  }
  return NextResponse.json({ ok: true, removed });
}
