/**
 * POST /api/admin/confessions/block — { targetType: CONFESSION|COMMENT, targetId, blocked, reason? }
 * Bars (or lets back) the author of that post from posting and commenting
 * on the Confession Wall, without telling the moderator who they are.
 * A reason is needed to block. → { blocked }
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { setConfessionAuthorBlocked } from "@/lib/confessions-admin";
import { confessionAdminError, targetTypeOf } from "@/lib/confession-admin-route";

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const b = (await request.json().catch(() => ({}))) as { targetType?: unknown; targetId?: unknown; blocked?: unknown; reason?: unknown };
  const type = targetTypeOf(b.targetType);
  if (!type || typeof b.targetId !== "string" || typeof b.blocked !== "boolean") {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  try {
    return NextResponse.json(await setConfessionAuthorBlocked(auth.id, { type, id: b.targetId }, b.blocked, b.reason));
  } catch (err) {
    return confessionAdminError(err);
  }
}
