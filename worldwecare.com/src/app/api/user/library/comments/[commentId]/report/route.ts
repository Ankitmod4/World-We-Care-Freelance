/**
 * POST /api/user/library/comments/[commentId]/report — report a library clip comment.
 *
 * Body: { reason: ReportReason, notes?: string (≤ 2000) } → { ok: true, duplicate }
 * 404 when the comment doesn't exist or was removed; 400 for your own comment.
 * Contract and behaviour: src/lib/comment-reports.ts.
 */
import { NextRequest } from "next/server";
import { handleCommentReport } from "@/lib/comment-report-route";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ commentId: string }> },
) {
  const { commentId } = await params;
  return handleCommentReport(request, "CLIP_COMMENT", commentId);
}
