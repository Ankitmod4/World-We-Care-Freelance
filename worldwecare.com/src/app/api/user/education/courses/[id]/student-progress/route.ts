/**
 * GET /api/user/education/courses/[id]/student-progress → { course, students } — the teacher.
 * Per learner with an active place: attendance (classes they could attend), work handed in and
 * marked with the average mark, lessons done, last attended, and their learning plan when shared.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { eduError } from "@/lib/education-route";
import { courseStudentProgress } from "@/lib/student-progress";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json(await courseStudentProgress((await params).id, auth.id), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return eduError(err);
  }
}
