/**
 * POST /api/user/education/courses/[id]/sessions/[sessionId]/moderate
 *      { action: "close" | "open" | "hide" | "show" | "answered" | "unanswered", messageId? } → the messages.
 *      The teacher: close or reopen the chat, hide a message, mark a question answered.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { bodyOf, eduError } from "@/lib/education-route";
import { moderateClass } from "@/lib/classroom";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; sessionId: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, sessionId } = await params;
  try {
    return NextResponse.json(await moderateClass(id, sessionId, auth.id, await bodyOf(request)));
  } catch (err) {
    return eduError(err);
  }
}
