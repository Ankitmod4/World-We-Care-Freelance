/**
 * GET /api/admin/activity?status=OPEN|REVIEWED|ALL&page=&userId= → the unusual-activity list (members.manage).
 * See lib/activity-monitor for the signals. Checked every hour; POST /api/admin/activity/scan checks now.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { listActivityFlags } from "@/lib/activity-monitor";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const sp = request.nextUrl.searchParams;
  return NextResponse.json(
    await listActivityFlags({ status: sp.get("status"), page: sp.get("page"), userId: sp.get("userId") }),
    { headers: { "Cache-Control": "no-store" } },
  );
}
