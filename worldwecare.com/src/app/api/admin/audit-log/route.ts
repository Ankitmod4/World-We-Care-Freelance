/**
 * GET /api/admin/audit-log — what the team did, newest first.
 * Filters: adminId, action, from, to (dates), page, perPage.
 * Super Admin only (API_RULES).
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requireOwner } from "@/lib/admin-auth";
import { listAuditLog } from "@/lib/audit-log";
import { pageParam, sizeParam } from "@/lib/query-params";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const denied = requireOwner(auth);
  if (denied) return denied;
  const sp = request.nextUrl.searchParams;
  return NextResponse.json(
    await listAuditLog({
      adminId: sp.get("adminId") || undefined,
      action: sp.get("action") || undefined,
      from: sp.get("from") || undefined,
      to: sp.get("to") || undefined,
      page: pageParam(sp) ?? 1,
      perPage: sizeParam(sp, "perPage") ?? 50,
    }),
  );
}
