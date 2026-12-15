/** GET /api/user/education/courses/[id]/assignments/[assignmentId]/submissions → { assignment, learners }. The teacher: every enrolled learner, with their work. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { eduError } from "@/lib/education-route";
import { listSubmissions } from "@/lib/course-assignments";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string; assignmentId: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, assignmentId } = await params;
  try {
    return NextResponse.json(await listSubmissions(id, assignmentId, auth.id), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return eduError(err);
  }
}
