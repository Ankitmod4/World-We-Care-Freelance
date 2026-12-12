/**
 * POST /api/admin/confessions/[id]/decision — { decision: approve|reject|remove|restore, reason? }
 * `remove` needs a reason (the author is told). → the detail, as GET [id].
 * 409 when the confession has moved on (another moderator acted first).
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { CONFESSION_DECISIONS, decideConfession, type ConfessionDecision } from "@/lib/confessions-admin";
import { confessionAdminError } from "@/lib/confession-admin-route";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const b = (await request.json().catch(() => ({}))) as { decision?: unknown; reason?: unknown };
  if (!CONFESSION_DECISIONS.includes(b.decision as ConfessionDecision)) {
    return NextResponse.json({ error: "Invalid decision" }, { status: 400 });
  }
  try {
    return NextResponse.json(await decideConfession(auth.id, id, b.decision as ConfessionDecision, b.reason));
  } catch (err) {
    return confessionAdminError(err);
  }
}
