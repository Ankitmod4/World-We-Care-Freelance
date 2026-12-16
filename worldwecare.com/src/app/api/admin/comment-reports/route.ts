/**
 * GET /api/admin/comment-reports — every report that isn't about a feed
 * post or a place: comments, members, messages, events and the rest.
 *
 * Query: status=OPEN|RESOLVED|DISMISSED (default OPEN), kind=
 * ReportKind (optional), page (1+), perPage (5..100, default 25).
 * → { items, total, page, perPage, totalPages, counts: { OPEN, RESOLVED, DISMISSED } }
 * (counts respect `kind`). Any admin role.
 */
import { NextRequest, NextResponse } from "next/server";
import { ReportStatus } from "@prisma/client";
import { requireAdmin } from "@/lib/admin-auth";
import { isReportKind, listCommentReports, reportKindsFor } from "@/lib/comment-reports";
import { pageParam, sizeParam } from "@/lib/query-params";

export const dynamic = "force-dynamic";

const STATUSES: readonly ReportStatus[] = [ReportStatus.OPEN, ReportStatus.RESOLVED, ReportStatus.DISMISSED];

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const params = new URL(request.url).searchParams;
  const statusRaw = (params.get("status") ?? "OPEN").toUpperCase();
  const status = STATUSES.find((s) => s === statusRaw) ?? ReportStatus.OPEN;
  const kindRaw = params.get("kind");
  if (kindRaw && !isReportKind(kindRaw)) {
    return NextResponse.json({ error: "Invalid kind" }, { status: 400 });
  }
  // Without community.posts this admin works their own team's kinds only
  // (broadcasts, class chat, groups: lib/comment-reports reportKindsFor).
  const allowed = reportKindsFor(auth);
  const kind = kindRaw && isReportKind(kindRaw) ? kindRaw : undefined;
  if (allowed && kind && !allowed.includes(kind)) {
    return NextResponse.json({ error: "You can't see reports of that kind." }, { status: 403 });
  }
  const result = await listCommentReports({
    status,
    kind,
    onlyKinds: allowed,
    page: pageParam(params) ?? 1,
    perPage: sizeParam(params, "perPage") ?? 25,
  });
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
