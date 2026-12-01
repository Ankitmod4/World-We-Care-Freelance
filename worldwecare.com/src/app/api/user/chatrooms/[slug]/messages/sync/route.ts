/**
 * GET /api/user/chatrooms/[slug]/messages/sync?ids=a,b,c
 *
 * The polling twin of the SSE `updated` / `deleted` events, for clients
 * without EventSource (the native app). Pass the ids of the messages on
 * screen (max 100); get back the current copy of each one still visible
 * to you, and the ids that are gone (deleted, removed by a moderator,
 * no longer visible).
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { getRoomForUser, messagesForViewer } from "@/lib/chat-user";
import { getBlockedIds } from "@/lib/blocks";

export const dynamic = "force-dynamic";

const MAX_IDS = 100;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { slug } = await params;
  const room = await getRoomForUser({ viewerId: auth.id, slug });
  if (!room) return NextResponse.json({ error: "Room not found" }, { status: 404 });
  if (!room.canRead) {
    return NextResponse.json({ error: "Join this room to read messages", locked: true }, { status: 403 });
  }
  const ids = (new URL(request.url).searchParams.get("ids") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s.length <= 40);
  if (ids.length > MAX_IDS) {
    return NextResponse.json({ error: `At most ${MAX_IDS} ids.` }, { status: 400 });
  }
  const res = await messagesForViewer({
    roomId: room.id,
    viewerId: auth.id,
    ids,
    blockedIds: await getBlockedIds(auth.id),
    moderator: room.isModerator,
  });
  return NextResponse.json(res);
}
