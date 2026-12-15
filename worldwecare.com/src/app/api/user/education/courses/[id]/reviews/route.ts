/**
 * GET    /api/user/education/courses/[id]/reviews?cursor= → { summary, items, nextCursor, mine, reviewBlockedReason, isTeacher }.
 *        Public for a published course.
 * POST   { rating: 1–5, body? } → the same, with "mine" saved. Learners once a class has taken place; one per account
 *        (posting again edits it).
 * DELETE → the same, without "mine".
 */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, requireUser } from "@/lib/user-auth";
import { bodyOf, eduError } from "@/lib/education-route";
import { tooFast } from "@/lib/spam-guard";
import { deleteMyReview, listReviews, saveReview } from "@/lib/course-reviews";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  const viewer = await getCurrentUser();
  try {
    return NextResponse.json(await listReviews((await params).id, viewer?.id ?? null, request.nextUrl.searchParams.get("cursor")), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return eduError(err);
  }
}

export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "comment");
  if (slow) return slow;
  try {
    const { id } = await params;
    await saveReview(id, auth, await bodyOf(request));
    return NextResponse.json(await listReviews(id, auth.id));
  } catch (err) {
    return eduError(err);
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const { id } = await params;
    await deleteMyReview(id, auth.id);
    return NextResponse.json(await listReviews(id, auth.id));
  } catch (err) {
    return eduError(err);
  }
}
