/**
 * POST { action: approve | reject | remove | restore, reason?, categoryId? }
 * (community.groups). Reject and remove need a reason, which the creator
 * reads. See lib/groups-admin.ts for what each one does.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { GroupReviewError, reviewGroup, type GroupDecision } from "@/lib/groups-admin";
import { publicError } from "@/lib/public-error";

const ACTIONS = new Set<GroupDecision>(["approve", "reject", "remove", "restore"]);

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as { action?: string; reason?: unknown; categoryId?: unknown };
  if (!ACTIONS.has(body.action as GroupDecision)) return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  try {
    const result = await reviewGroup(id, auth, body.action as GroupDecision, {
      reason: typeof body.reason === "string" ? body.reason : null,
      categoryId: typeof body.categoryId === "string" ? body.categoryId : null,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof GroupReviewError) return NextResponse.json({ error: err.message }, { status: err.status });
    return NextResponse.json({ error: publicError(err, "Review failed") }, { status: 400 });
  }
}
