/** GET /api/user/education/courses/[id]/sessions/[sessionId]/attendance — who joined this class (the teacher). */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { sessionAttendance } from "@/lib/courses";
import { eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string; sessionId: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, sessionId } = await params;
  try {
    return NextResponse.json(await sessionAttendance(id, sessionId, auth.id));
  } catch (err) {
    return eduError(err);
  }
}
