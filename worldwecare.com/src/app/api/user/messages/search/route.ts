/**
 * GET /api/user/messages/search?q= — search my conversations by the
 * other person's name and by message text (2+ characters).
 * → { results: [{ conversation, message: { id, body, isOwn, createdAt } | null }] }
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { searchConversations } from "@/lib/dm";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const q = new URL(request.url).searchParams.get("q") ?? "";
  return NextResponse.json({ results: await searchConversations(auth.id, q) });
}
