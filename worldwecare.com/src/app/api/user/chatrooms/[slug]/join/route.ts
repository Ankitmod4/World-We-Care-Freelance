/**
 * POST /api/user/chatrooms/[slug]/join
 * 200 { ok, joined, pending } — `pending: true` means a join request now
 * waits for a room moderator / admin (CRISIS and CAVALRY rooms).
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { joinRoom } from "@/lib/chat-user";
import { publicError } from "@/lib/public-error";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { slug } = await params;
  try {
    const res = await joinRoom({ slug, viewerId: auth.id, userName: auth.displayName, userAvatar: auth.avatarUrl });
    return NextResponse.json({ ok: true, ...res });
  } catch (err) {
    const msg = publicError(err, "Join failed");
    return NextResponse.json({ error: msg }, { status: msg === "Room not found" ? 404 : 400 });
  }
}
