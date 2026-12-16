/** POST — pull a broadcast off air. */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { endStream, withdrawRecording } from "@/lib/live-streams";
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
  const b = (await request.json().catch(() => ({}))) as { reason?: unknown; deleteRecording?: unknown };
  try {
    const reason = typeof b.reason === "string" ? b.reason : undefined;
    const { kicked } = await endStream(id, "ADMIN", reason);
    // Removing a prohibited broadcast removes its recording too, unless the
    // admin chose to keep it (e.g. a broadcast ended for running too long).
    const recordingRemoved = b.deleteRecording !== false ? await withdrawRecording(id) : false;
    const stream = await prisma.liveStream.findUnique({
      where: { id },
      select: { ownerUserId: true, title: true },
    });
    await logAdminAction({
      adminId: auth.id,
      action: "LIVE_STREAM_ENDED",
      targetUserId: stream?.ownerUserId ?? null,
      reason,
      meta: { streamId: id, title: stream?.title ?? null, recordingRemoved },
    });
    // kicked === false: marked ended and its key revoked, but the media
    // server didn't confirm the broadcaster was cut off.
    return NextResponse.json({ ok: true, recordingRemoved, cutOff: kicked !== false });
  } catch (err) {
    return NextResponse.json(
      { error: publicError(err, "Couldn't end that.") },
      { status: 400 },
    );
  }
}
