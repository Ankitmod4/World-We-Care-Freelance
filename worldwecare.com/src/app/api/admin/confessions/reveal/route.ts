/**
 * POST /api/admin/confessions/reveal — { targetType: CONFESSION|COMMENT, targetId, reason }
 * → { author: { id, displayName, email, isActive, banned, joinedAt } }
 *
 * Only for an anonymous post that has been reported, with a reason of
 * at least 10 characters. Every call is written to the audit log and
 * shows in the confession's history.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { revealConfessionAuthor } from "@/lib/confessions-admin";
import { confessionAdminError, targetTypeOf } from "@/lib/confession-admin-route";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const b = (await request.json().catch(() => ({}))) as { targetType?: unknown; targetId?: unknown; reason?: unknown };
  const type = targetTypeOf(b.targetType);
  if (!type || typeof b.targetId !== "string") return NextResponse.json({ error: "Invalid target" }, { status: 400 });
  try {
    const author = await revealConfessionAuthor(auth.id, { type, id: b.targetId }, b.reason);
    return NextResponse.json({ author }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return confessionAdminError(err);
  }
}
