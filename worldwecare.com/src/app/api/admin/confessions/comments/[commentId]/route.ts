/** POST /api/admin/confessions/comments/[commentId] — { action: remove|restore, reason? } → the confession's detail. */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { moderateConfessionComment } from "@/lib/confessions-admin";
import { confessionAdminError } from "@/lib/confession-admin-route";

export async function POST(request: NextRequest, { params }: { params: Promise<{ commentId: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { commentId } = await params;
  const b = (await request.json().catch(() => ({}))) as { action?: unknown; reason?: unknown };
  if (b.action !== "remove" && b.action !== "restore") return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  try {
    return NextResponse.json(await moderateConfessionComment(auth.id, commentId, b.action, b.reason));
  } catch (err) {
    return confessionAdminError(err);
  }
}
