/**
 * POST /api/user/education/courses/[id]/sessions/[sessionId]/presence → ClassPresence.
 *      The class page's heartbeat, every 20 seconds while it's open. For learners who joined it
 *      stamps "last seen" (in class now = seen in the last minute) while the class is on; for the
 *      teacher it only answers. The answer: how many are in class, raised hands, the viewer's
 *      learners (muted / removed: a removed learner's page closes) or, for the teacher, everyone
 *      who joined, raised hands first.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { eduError } from "@/lib/education-route";
import { classHeartbeat } from "@/lib/classroom";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; sessionId: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, sessionId } = await params;
  try {
    return NextResponse.json(await classHeartbeat(id, sessionId, auth.id), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return eduError(err);
  }
}
