/**
 * POST /api/user/education/courses/[id]/sessions/[sessionId]/hand { raised: boolean, learner?: "self" | <child id> }
 *      → ClassPresence. A learner who joined raises (while the class is on) or lowers their hand; a parent
 *      for their child. 409 NOT_JOINED before Join; 403 REMOVED_FROM_CLASS once the teacher removed them.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { bodyOf, eduError } from "@/lib/education-route";
import { setHand } from "@/lib/classroom";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; sessionId: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, sessionId } = await params;
  try {
    return NextResponse.json(await setHand(id, sessionId, auth.id, await bodyOf(request)));
  } catch (err) {
    return eduError(err);
  }
}
