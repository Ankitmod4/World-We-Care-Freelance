/** POST /api/user/education/courses/[id]/submissions/[submissionId]/link → { url, expiresAt }. Five minutes, for the teacher or the account that handed it in. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { eduError } from "@/lib/education-route";
import { submissionFileLink } from "@/lib/course-assignments";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; submissionId: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, submissionId } = await params;
  try {
    return NextResponse.json(await submissionFileLink(id, submissionId, auth.id), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return eduError(err);
  }
}
