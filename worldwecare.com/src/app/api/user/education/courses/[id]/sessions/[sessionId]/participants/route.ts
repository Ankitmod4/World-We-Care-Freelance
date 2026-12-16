/**
 * POST /api/user/education/courses/[id]/sessions/[sessionId]/participants
 *      { action: "lower" | "mute" | "unmute" | "remove" | "readmit", enrollmentId, reason? } → ClassPresence.
 *      The teacher: lower a raised hand; mute a learner in this class's chat (or unmute); remove a learner
 *      from this class with an optional reason (≤300; they can't rejoin or post, and the account is told);
 *      let them back in.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { bodyOf, eduError } from "@/lib/education-route";
import { manageParticipant } from "@/lib/classroom";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; sessionId: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, sessionId } = await params;
  try {
    return NextResponse.json(await manageParticipant(id, sessionId, auth.id, await bodyOf(request)));
  } catch (err) {
    return eduError(err);
  }
}
