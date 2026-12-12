/**
 * Shared body of the two member report routes on the Confession Wall:
 *   POST /api/user/confessions/[id]/report
 *   POST /api/user/confessions/comments/[commentId]/report
 * Body: { reason: ReportReason, notes?: string (≤ 2000) } → { ok: true, duplicate }
 */
import { NextRequest, NextResponse } from "next/server";
import type { ConfessionReportTarget } from "@prisma/client";
import { requireUser } from "./user-auth";
import { isValidReason } from "./posts-user";
import { ConfessionReportError, fileConfessionReport } from "./confession-reports";
import { tooFast } from "./spam-guard";

export async function handleConfessionReport(
  request: NextRequest,
  targetType: ConfessionReportTarget,
  targetId: string,
): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "report");
  if (slow) return slow;
  const body = (await request.json().catch(() => ({}))) as { reason?: unknown; notes?: unknown };
  if (!isValidReason(body.reason)) return NextResponse.json({ error: "Invalid reason" }, { status: 400 });
  if (body.notes != null && typeof body.notes !== "string") return NextResponse.json({ error: "Invalid notes" }, { status: 400 });
  if (typeof body.notes === "string" && body.notes.length > 2000) {
    return NextResponse.json({ error: "Notes must be 2000 characters or fewer" }, { status: 400 });
  }
  try {
    const r = await fileConfessionReport({
      reporterId: auth.id,
      targetType,
      targetId,
      reason: body.reason,
      notes: typeof body.notes === "string" ? body.notes : undefined,
    });
    return NextResponse.json({ ok: true, duplicate: r.duplicate });
  } catch (err) {
    if (err instanceof ConfessionReportError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("[confession report]", err);
    return NextResponse.json({ error: "Report failed" }, { status: 500 });
  }
}
