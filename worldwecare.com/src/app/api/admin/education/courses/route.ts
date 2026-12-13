/** GET /api/admin/education/courses?filter=PENDING|PUBLISHED|REJECTED|ARCHIVED|REMOVED|DRAFT|ALL&q=&page=&perPage= (education.manage) */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { listCoursesAdmin } from "@/lib/courses-admin";
import { pageParam, sizeParam } from "@/lib/query-params";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const sp = request.nextUrl.searchParams;
  return NextResponse.json(
    await listCoursesAdmin({ filter: sp.get("filter")?.toUpperCase(), q: sp.get("q"), page: pageParam(sp) ?? 1, perPage: sizeParam(sp, "perPage") ?? 25 }),
  );
}
