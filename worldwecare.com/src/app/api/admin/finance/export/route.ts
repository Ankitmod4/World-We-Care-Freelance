/**
 * GET /api/admin/finance/export?type=donations|payouts&from=YYYY-MM-DD&to=YYYY-MM-DD → a CSV download.
 * Donations: one row per paid donation or course fee. Payouts: one row per paid payout (method type
 * only, never account details). finance.donations or finance.payouts.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { ReportError, donationsCsv, payoutsCsv } from "@/lib/finance-reports";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const sp = request.nextUrl.searchParams;
  const type = sp.get("type");
  if (type !== "donations" && type !== "payouts") {
    return NextResponse.json({ error: "Choose donations or payouts." }, { status: 400 });
  }
  try {
    const { filename, csv } = await (type === "donations" ? donationsCsv : payoutsCsv)({ from: sp.get("from"), to: sp.get("to") });
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof ReportError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
}
