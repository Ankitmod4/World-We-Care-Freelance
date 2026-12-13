/** GET /api/admin/cavalry/reports?status=OPEN|RESOLVED|DISMISSED|ALL&page=&perPage= */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { listAidReports } from "@/lib/aid-admin";
import { pageParam, sizeParam } from "@/lib/query-params";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const sp = request.nextUrl.searchParams;
  return NextResponse.json(
    await listAidReports(auth, {
      status: sp.get("status")?.toUpperCase(),
      page: pageParam(sp) ?? 1,
      perPage: sizeParam(sp, "perPage") ?? 25,
    }),
  );
}
