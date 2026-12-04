/**
 * GET /api/user/chatrooms/[slug]/requests — pending join requests.
 * Room moderators only (CRISIS / CAVALRY rooms put joiners in PENDING).
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { listJoinRequests } from "@/lib/chat-user";
import { publicError } from "@/lib/public-error";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { slug } = await params;
  try {
    return NextResponse.json({ requests: await listJoinRequests(auth.id, slug) });
  } catch (err) {
    const msg = publicError(err);
    const status = msg === "Room not found" ? 404 : msg === "Moderators only" ? 403 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
