/**
 * GET /api/user/education/courses/[id]/sessions/[sessionId]/classroom → { role, course, teacher, session, learners,
 *     recordings, attendance, canPost }. The class's own page: where to join, the chat, recordings. The teacher and
 *     enrolled learners.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { eduError } from "@/lib/education-route";
import { getClassroom } from "@/lib/classroom";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string; sessionId: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, sessionId } = await params;
  try {
    return NextResponse.json(await getClassroom(id, sessionId, auth.id), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return eduError(err);
  }
}
