/** GET conversion status · DELETE discards the asset. Any admin. */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { discardVideo, readVideoStatus } from "@/lib/video-status";
import { prisma } from "@/lib/db";
import { allows } from "@/lib/admin-permissions";
import { logAdminAction } from "@/lib/admin-action-log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const status = await readVideoStatus(id, { id: auth.id, isAdmin: true });
  if (!status) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(status);
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  // A video an admin just uploaded (theirs) can be discarded by them; anyone
  // else's, including members' videos, only by the community moderators
  // (content removal) — and it is logged.
  const asset = await prisma.videoAsset.findUnique({ where: { id }, select: { ownerId: true } });
  if (!asset) return NextResponse.json({ ok: false }, { status: 404 });
  const own = asset.ownerId === auth.id;
  if (!own && !allows(auth, "community.posts")) {
    return NextResponse.json({ error: "You can only discard videos you uploaded." }, { status: 403 });
  }
  const ok = await discardVideo(id, { id: auth.id, isAdmin: true });
  if (ok && !own) {
    await logAdminAction({ adminId: auth.id, action: "POST_REMOVED", targetUserId: null, reason: "Video discarded", meta: { videoAssetId: id } });
  }
  return NextResponse.json({ ok }, { status: ok ? 200 : 404 });
}
