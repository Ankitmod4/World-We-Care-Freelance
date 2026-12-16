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
import { isReportKind, listCommentReports, LIVE_REPORT_KINDS } from "@/lib/comment-reports";
import { allows } from "@/lib/admin-permissions";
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
  // Without community.posts this admin works broadcast reports only.
  const liveOnly = !allows(auth, "community.posts");
  const kind = kindRaw && isReportKind(kindRaw) ? kindRaw : undefined;
  if (liveOnly && kind && !LIVE_REPORT_KINDS.includes(kind)) {
    return NextResponse.json({ error: "You can only see reports about live broadcasts." }, { status: 403 });
  }
  const result = await listCommentReports({
    status,
    kind,
    onlyKinds: liveOnly ? LIVE_REPORT_KINDS : undefined,
    page: pageParam(params) ?? 1,
    perPage: sizeParam(params, "perPage") ?? 25,
  });
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
