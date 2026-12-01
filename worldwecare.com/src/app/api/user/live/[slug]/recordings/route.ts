/**
 * GET /api/user/live/[slug]/recordings — watch a broadcast back.
 *
 * Signed-in members, once the stream has ENDED (the owner at any time).
 * Returns the recorded segments as signed MP4 links on the MediaMTX
 * playback server, or `available: false` with a reason a person can read
 * (never recorded, deleted by retention, playback not configured,
 * media server unreachable).
 */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/user-auth";
import { listStreamRecordings } from "@/lib/live-streams";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const viewer = await getCurrentUser();
  if (!viewer) return NextResponse.json({ error: "Sign in to watch." }, { status: 401 });
  const res = await listStreamRecordings(slug, viewer.id);
  if (!res) return NextResponse.json({ error: "Not found" }, { status: 404 });
  // The links are signed for this member's session window — don't let a cache keep them.
  return NextResponse.json(res, { headers: { "Cache-Control": "no-store, private" } });
}
