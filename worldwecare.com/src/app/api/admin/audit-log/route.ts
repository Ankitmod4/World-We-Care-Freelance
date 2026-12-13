/**
 * GET /api/admin/audit-log — what the team did, newest first.
 * Filters: adminId, action, targetUserId, q (reason or member), from, to (dates), page, perPage.
 * system.audit (API_RULES); Super Admins always.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { listAuditLog } from "@/lib/audit-log";
import { pageParam, sizeParam } from "@/lib/query-params";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const sp = request.nextUrl.searchParams;
  return NextResponse.json(
    await listAuditLog({
      adminId: sp.get("adminId") || undefined,
      action: sp.get("action") || undefined,
      targetUserId: sp.get("targetUserId") || undefined,
      q: sp.get("q") || undefined,
      from: sp.get("from") || undefined,
      to: sp.get("to") || undefined,
      page: pageParam(sp) ?? 1,
      perPage: sizeParam(sp, "perPage") ?? 50,
    }),
  );
}
