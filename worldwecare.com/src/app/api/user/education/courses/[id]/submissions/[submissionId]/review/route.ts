/** POST /api/user/education/courses/[id]/submissions/[submissionId]/review { score?, feedback? } → { assignment, learners } (as …/submissions). The teacher marks work; the learner is told. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { bodyOf, eduError } from "@/lib/education-route";
import { reviewSubmission } from "@/lib/course-assignments";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; submissionId: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, submissionId } = await params;
  try {
    return NextResponse.json(await reviewSubmission(id, submissionId, auth.id, await bodyOf(request)));
  } catch (err) {
    return eduError(err);
  }
}
