/**
 * GET /api/admin/finance/report?from=YYYY-MM-DD&to=YYYY-MM-DD&groupBy=day|week|month
 * Money in (donations and course fees), refunds, payouts, the platform's fees, a time series and
 * top recipients. Default: the last 30 days; at most 400. finance.donations or finance.payouts.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { ReportError, financeReport } from "@/lib/finance-reports";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const sp = request.nextUrl.searchParams;
  try {
    return NextResponse.json(await financeReport({ from: sp.get("from"), to: sp.get("to"), groupBy: sp.get("groupBy") }));
  } catch (err) {
    if (err instanceof ReportError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
}
