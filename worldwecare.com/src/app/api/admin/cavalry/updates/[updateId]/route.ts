/** POST /api/admin/cavalry/updates/[updateId] — { action: remove|restore, reason? }. */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { moderateAidUpdate } from "@/lib/aid-admin";
import { aidError, bodyOf } from "@/lib/aid-route";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ updateId: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { updateId } = await params;
  try {
    const b = await bodyOf(request);
    return NextResponse.json(await moderateAidUpdate(auth, updateId, b.action, b.reason));
  } catch (err) {
    return aidError(err);
  }
}
