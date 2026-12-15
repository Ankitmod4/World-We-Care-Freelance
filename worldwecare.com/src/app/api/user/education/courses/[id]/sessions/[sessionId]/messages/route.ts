/**
 * GET  /api/user/education/courses/[id]/sessions/[sessionId]/messages?after=<ISO time> → { items, chatClosed } (the latest 200, oldest first).
 * POST { body, kind?: "CHAT" | "QUESTION", learner? } → the same. Learners from 15 minutes before the class to 15 minutes
 *      after it; the teacher any time. A parent posts for their child, named as such.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { bodyOf, eduError } from "@/lib/education-route";
import { tooFast } from "@/lib/spam-guard";
import { listClassMessages, postClassMessage } from "@/lib/classroom";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; sessionId: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, sessionId } = await params;
  try {
    return NextResponse.json(await listClassMessages(id, sessionId, auth.id, request.nextUrl.searchParams.get("after")), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return eduError(err);
  }
}

export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "message");
  if (slow) return slow;
  const { id, sessionId } = await params;
  try {
    return NextResponse.json(await postClassMessage(id, sessionId, auth, await bodyOf(request)));
  } catch (err) {
    return eduError(err);
  }
}
