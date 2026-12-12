/** GET /api/admin/confessions/reports?status=OPEN|RESOLVED|DISMISSED&page=&perPage= → the wall's report queue. */
import { NextRequest, NextResponse } from "next/server";
import { ReportStatus } from "@prisma/client";
import { requireAdmin } from "@/lib/admin-auth";
import { listConfessionReports } from "@/lib/confession-reports";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const sp = new URL(request.url).searchParams;
  const s = sp.get("status");
  const status = s && s in ReportStatus ? (s as ReportStatus) : ReportStatus.OPEN;
  return NextResponse.json(
    await listConfessionReports({ status, page: Number(sp.get("page")) || 1, perPage: Number(sp.get("perPage")) || 25 }),
  );
}
