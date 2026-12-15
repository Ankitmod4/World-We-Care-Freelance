/** POST /api/user/education/courses/[id]/reviews/[reviewId]/reply { reply } → the reviews. The teacher; an empty reply removes it. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { bodyOf, eduError } from "@/lib/education-route";
import { tooFast } from "@/lib/spam-guard";
import { listReviews, replyToReview } from "@/lib/course-reviews";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; reviewId: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "comment");
  if (slow) return slow;
  const { id, reviewId } = await params;
  try {
    await replyToReview(id, reviewId, auth.id, (await bodyOf(request)).reply);
    return NextResponse.json(await listReviews(id, auth.id));
  } catch (err) {
    return eduError(err);
  }
}
