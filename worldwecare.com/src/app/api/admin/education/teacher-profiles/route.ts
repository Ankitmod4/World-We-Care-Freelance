/**
 * GET /api/admin/education/teacher-profiles?page=&perPage= → { total, page, perPage, items }.
 * Verified teachers' profiles changed since the Education team last looked,
 * oldest change first. Each item lists the changed fields, before and after.
 * See src/lib/teacher-profile-review.ts.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { listTeacherProfileChanges } from "@/lib/teacher-profile-review";
import { eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const sp = request.nextUrl.searchParams;
  try {
    const page = Number.parseInt(sp.get("page") ?? "1", 10) || 1;
    const perPage = Number.parseInt(sp.get("perPage") ?? "20", 10) || 20;
    return NextResponse.json(await listTeacherProfileChanges({ page, perPage }), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return eduError(err);
  }
}
