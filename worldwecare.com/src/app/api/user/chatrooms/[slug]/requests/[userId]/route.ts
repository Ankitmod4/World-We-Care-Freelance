/**
 * POST /api/user/chatrooms/[slug]/requests/[userId] — { action: "approve" | "decline" }
 * A room moderator answers a pending join request.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { decideJoinRequest } from "@/lib/chat-user";
import { publicError } from "@/lib/public-error";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string; userId: string }> },
) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { slug, userId } = await params;
  const b = (await request.json().catch(() => ({}))) as { action?: unknown };
  if (b.action !== "approve" && b.action !== "decline") {
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  }
  try {
    await decideJoinRequest({ viewerId: auth.id, slug, userId, approve: b.action === "approve" });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = publicError(err);
    const status = msg === "Room not found" || msg === "Request not found" ? 404 : msg === "Moderators only" ? 403 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
