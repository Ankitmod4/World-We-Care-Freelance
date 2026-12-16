/**
 * POST /api/admin/confessions/suspend — { targetType: CONFESSION|COMMENT, targetId, days, reason }
 * Suspends the author of a reported confession or comment from the whole
 * site for 1–365 days, without telling the moderator who they are.
 * Needs "Suspend members" too. → { suspended, until }
 */
import { NextRequest, NextResponse } from "next/server";
import { hasPermission, requireAdmin } from "@/lib/admin-auth";
import { suspendConfessionAuthor } from "@/lib/confessions-admin";
import { confessionAdminError, targetTypeOf } from "@/lib/confession-admin-route";

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  if (!hasPermission(auth, "members.suspend") && !hasPermission(auth, "members.manage")) {
    return NextResponse.json({ error: "Your role can't suspend members." }, { status: 403 });
  }
  const b = (await request.json().catch(() => ({}))) as { targetType?: unknown; targetId?: unknown; days?: unknown; reason?: unknown };
  const type = targetTypeOf(b.targetType);
  if (!type || typeof b.targetId !== "string" || typeof b.days !== "number") {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  try {
    return NextResponse.json(await suspendConfessionAuthor(auth.id, { type, id: b.targetId }, b.days, b.reason));
  } catch (err) {
    return confessionAdminError(err);
  }
}
