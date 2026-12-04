/**
 * GET /api/admin/posts/reports — paginated report queue.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { listReports, type ReportStatusFilter } from "@/lib/posts-admin";
import { pageParam, sizeParam } from "@/lib/query-params";

const STATUSES = new Set<ReportStatusFilter>(["all", "open", "resolved", "dismissed"]);

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const params = new URL(request.url).searchParams;
  const statusRaw = (params.get("status") ?? "open") as ReportStatusFilter;
  const status = STATUSES.has(statusRaw) ? statusRaw : "open";
  const reason = params.get("reason") ?? undefined;
  const page = pageParam(params) ?? 1;
  const perPage = sizeParam(params, "perPage") ?? 25;
  const result = await listReports({ status, reason, page, perPage });
  return NextResponse.json(result);
}
