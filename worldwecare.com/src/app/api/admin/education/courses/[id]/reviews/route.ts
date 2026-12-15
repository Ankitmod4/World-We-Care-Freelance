/** GET /api/admin/education/courses/[id]/reviews → { items }. Every review, hidden ones included. */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { listReviewsAdmin } from "@/lib/course-reviews";
import { eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json({ items: await listReviewsAdmin((await params).id) }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return eduError(err);
  }
}
