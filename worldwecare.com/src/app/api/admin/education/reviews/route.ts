/**
 * GET /api/admin/education/reviews?filter=ALL|HIDDEN&q=&page=&perPage=
 *   → { filter, counts: { ALL, HIDDEN }, total, page, perPage, items }.
 * Recent course reviews across every course, newest first, hidden ones
 * included and marked. Hide or restore one through
 * POST /api/admin/education/courses/[courseId]/reviews/[reviewId].
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { listRecentReviewsAdmin } from "@/lib/course-reviews-admin";
import { eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const sp = request.nextUrl.searchParams;
  try {
    return NextResponse.json(
      await listRecentReviewsAdmin({
        filter: sp.get("filter"),
        q: sp.get("q"),
        page: Number.parseInt(sp.get("page") ?? "1", 10) || 1,
        perPage: Number.parseInt(sp.get("perPage") ?? "25", 10) || 25,
      }),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return eduError(err);
  }
}
