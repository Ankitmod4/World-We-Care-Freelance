/**
 * GET /api/admin/statistics?from=YYYY-MM-DD&to=YYYY-MM-DD[&format=csv]
 * Platform statistics for the range, limited to the sections the admin's
 * role covers (src/lib/platform-stats.ts). `format=csv` downloads them.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { ReportError } from "@/lib/finance-reports";
import { platformStats, statsCsv } from "@/lib/platform-stats";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const sp = request.nextUrl.searchParams;
  try {
    const stats = await platformStats(auth, { from: sp.get("from"), to: sp.get("to") });
    if (sp.get("format") === "csv") {
      const { filename, csv } = statsCsv(stats);
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    }
    return NextResponse.json(stats);
  } catch (err) {
    if (err instanceof ReportError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
}
