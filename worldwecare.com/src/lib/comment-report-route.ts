/**
 * Shared body of the three member "report a comment" routes:
 *   POST /api/user/articles/comments/[commentId]/report
 *   POST /api/user/library/comments/[commentId]/report
 *   POST /api/user/gratitude/comments/[commentId]/report
 *
 * Body: { reason: ReportReason, notes?: string (≤ 2000) }
 * → { ok: true, duplicate: boolean }
 */
import { NextRequest, NextResponse } from "next/server";
import type { ContentCommentKind } from "@prisma/client";
import { requireUser } from "./user-auth";
import { isValidReason } from "./posts-user";
import { CommentReportError, reportContentComment } from "./comment-reports";
import { tooFast } from "./spam-guard";

export async function handleCommentReport(
  request: NextRequest,
  kind: ContentCommentKind,
  commentId: string,
): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "report");
  if (slow) return slow;
  const body = (await request.json().catch(() => ({}))) as { reason?: unknown; notes?: unknown };
  if (!isValidReason(body.reason)) {
    return NextResponse.json({ error: "Invalid reason" }, { status: 400 });
  }
  if (body.notes !== undefined && body.notes !== null && typeof body.notes !== "string") {
    return NextResponse.json({ error: "Invalid notes" }, { status: 400 });
  }
  if (typeof body.notes === "string" && body.notes.length > 2000) {
    return NextResponse.json({ error: "Notes must be 2000 characters or fewer" }, { status: 400 });
  }
  try {
    const r = await reportContentComment({
      kind,
      commentId,
      reporterId: auth.id,
      reason: body.reason,
      notes: typeof body.notes === "string" ? body.notes : undefined,
    });
    return NextResponse.json({ ok: true, duplicate: r.duplicate });
  } catch (err) {
    if (err instanceof CommentReportError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Report failed" }, { status: 500 });
  }
}
