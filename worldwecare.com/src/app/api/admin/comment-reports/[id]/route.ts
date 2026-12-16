/**
 * PATCH /api/admin/comment-reports/[id]
 *
 * Body: { action: "resolve" | "dismiss", resolution?: string (≤ 2000), removeComment?: boolean }
 * → { ok: true, status, commentRemoved, closed }
 *
 * removeComment (resolve only) takes the comment down through its kind's
 * own moderation path and resolves every other open report on it.
 * 404 unknown report, 409 already closed. Any admin role.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { closeCommentReport, CommentReportError, LIVE_REPORT_KINDS, reportKindOf } from "@/lib/comment-reports";
import { allows } from "@/lib/admin-permissions";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  if (!allows(auth, "community.posts")) {
    const kind = await reportKindOf(id);
    if (!kind || !LIVE_REPORT_KINDS.includes(kind)) {
      return NextResponse.json({ error: "You can only handle reports about live broadcasts." }, { status: 403 });
    }
  }
  const b = (await request.json().catch(() => ({}))) as {
    action?: unknown;
    resolution?: unknown;
    removeComment?: unknown;
  };
  if (b.action !== "resolve" && b.action !== "dismiss") {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }
  if (b.resolution !== undefined && b.resolution !== null && typeof b.resolution !== "string") {
    return NextResponse.json({ error: "Invalid resolution" }, { status: 400 });
  }
  if (typeof b.resolution === "string" && b.resolution.length > 2000) {
    return NextResponse.json({ error: "Resolution must be 2000 characters or fewer" }, { status: 400 });
  }
  if (b.removeComment !== undefined && typeof b.removeComment !== "boolean") {
    return NextResponse.json({ error: "Invalid removeComment" }, { status: 400 });
  }
  try {
    const r = await closeCommentReport({
      adminId: auth.id,
      id,
      action: b.action,
      resolution: typeof b.resolution === "string" ? b.resolution : null,
      removeComment: b.removeComment === true,
    });
    return NextResponse.json(r);
  } catch (err) {
    if (err instanceof CommentReportError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Action failed" }, { status: 500 });
  }
}
