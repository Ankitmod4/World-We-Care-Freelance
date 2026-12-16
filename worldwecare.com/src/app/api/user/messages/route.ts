/** GET /api/user/messages?box=primary|requests|archived — conversation list. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { listConversations, type ConversationBox } from "@/lib/dm";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const raw = new URL(request.url).searchParams.get("box");
  const box: ConversationBox = raw === "requests" || raw === "archived" ? raw : "primary";
  return NextResponse.json({ conversations: await listConversations(auth.id, box) });
}
