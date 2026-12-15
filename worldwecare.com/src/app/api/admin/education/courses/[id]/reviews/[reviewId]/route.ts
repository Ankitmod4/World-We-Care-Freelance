/**
 * POST /api/admin/education/courses/[id]/reviews/[reviewId] { action: "hide" | "restore", reason } → { items }.
 * A hidden review isn't shown or counted. The reviewer is told why.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { listReviewsAdmin, setReviewHidden } from "@/lib/course-reviews";
import { bodyOf, eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; reviewId: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id, reviewId } = await params;
  try {
    const b = await bodyOf(request);
    if (b.action !== "hide" && b.action !== "restore") return NextResponse.json({ error: "Choose hide or restore." }, { status: 400 });
    await setReviewHidden(auth, id, reviewId, b.action === "hide", b.reason);
    return NextResponse.json({ items: await listReviewsAdmin(id) });
  } catch (err) {
    return eduError(err);
  }
}
