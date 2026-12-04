/**
 * POST /api/user/reports — report a member, direct message, gratitude post,
 * event, petition, campaign or town hero. (Posts, comments, chat messages
 * and places have their own routes.)
 *
 * Body: { kind, id, reason: ReportReason, notes?: string (≤ 2000) }
 * → { ok: true, duplicate: boolean }
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { isValidReason } from "@/lib/posts-user";
import { CommentReportError } from "@/lib/comment-reports";
import { isReportable, reportContent } from "@/lib/content-reports";
import { publicError } from "@/lib/public-error";
import { tooFast } from "@/lib/spam-guard";

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "report");
  if (slow) return slow;
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  if (!isReportable(b.kind) || typeof b.id !== "string") {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  if (!isValidReason(b.reason)) return NextResponse.json({ error: "Invalid reason" }, { status: 400 });
  try {
    const r = await reportContent({
      kind: b.kind,
      id: b.id,
      reporterId: auth.id,
      reason: b.reason,
      notes: typeof b.notes === "string" ? b.notes.slice(0, 2000) : undefined,
    });
    return NextResponse.json({ ok: true, duplicate: r.duplicate });
  } catch (err) {
    const status = err instanceof CommentReportError ? err.status : 400;
    return NextResponse.json({ error: publicError(err, "Report failed") }, { status });
  }
}
