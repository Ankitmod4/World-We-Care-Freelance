/**
 * GET /api/admin/verifications?kind=&status=&q=&page=&perPage=
 *
 * Applications sent for review, in the kinds the admin's roles cover
 * (responders.manage, education.manage, rescue.manage). status defaults
 * to SUBMITTED (the queue, oldest first); ALL shows every status.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { pageParam, sizeParam } from "@/lib/query-params";
import { listVerificationsAdmin } from "@/lib/verifications";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const sp = request.nextUrl.searchParams;
  return NextResponse.json(
    await listVerificationsAdmin(auth, {
      kind: sp.get("kind")?.toUpperCase() || null,
      status: sp.get("status"),
      search: sp.get("q"),
      page: pageParam(sp) ?? 1,
      perPage: Math.min(sizeParam(sp, "perPage") ?? 25, 100),
    }),
  );
}
