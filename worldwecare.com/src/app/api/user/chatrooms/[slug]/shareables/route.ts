/**
 * GET /api/user/chatrooms/[slug]/shareables?q=
 * What a member can share in this room as a card: for a group's chat,
 * its missions and the petitions it backs; everywhere, live petitions
 * and campaigns (newest, or matching ?q= by title).
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { listShareables } from "@/lib/chat-user";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { slug } = await params;
  const result = await listShareables({ slug, viewerId: auth.id, q: new URL(request.url).searchParams.get("q") });
  if (!result) return NextResponse.json({ error: "Room not found" }, { status: 404 });
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
