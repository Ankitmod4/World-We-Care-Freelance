/**
 * POST /api/admin/cavalry/requests/[id]/decision — { decision: approve|remove|restore|resolve|close|reopen, reason? }.
 * remove needs a reason of 5+ characters. The author is told.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { decideAid } from "@/lib/aid-admin";
import { aidError, bodyOf } from "@/lib/aid-route";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    const b = await bodyOf(request);
    return NextResponse.json(await decideAid(auth, id, b.decision, b.reason));
  } catch (err) {
    return aidError(err);
  }
}
