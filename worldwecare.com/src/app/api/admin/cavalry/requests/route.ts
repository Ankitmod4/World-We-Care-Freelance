/**
 * GET /api/admin/cavalry/requests?filter=PENDING|REPORTED|ACTIVE|COMPLETED|DONE|REMOVED|ALL&section=&q=&page=&perPage=
 *   → { sections, filter, counts, completed (AidCompletedStats: completed, completedThisMonth, helpers, helpersThisMonth, closed), total, page, perPage, items }
 * Only the sections the admin's roles cover (rescue.manage, responders.manage).
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { listAidAdmin } from "@/lib/aid-admin";
import { pageParam, sizeParam } from "@/lib/query-params";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const sp = request.nextUrl.searchParams;
  return NextResponse.json(
    await listAidAdmin(auth, {
      filter: sp.get("filter")?.toUpperCase(),
      section: sp.get("section")?.toUpperCase(),
      q: sp.get("q"),
      page: pageParam(sp) ?? 1,
      perPage: sizeParam(sp, "perPage") ?? 25,
    }),
  );
}
