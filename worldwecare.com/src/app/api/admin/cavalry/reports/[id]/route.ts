/** POST /api/admin/cavalry/reports/[id] — { action: resolve|dismiss|takeDown, reason? }. takeDown needs a reason of 5+ characters. */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { closeAidReport } from "@/lib/aid-admin";
import { aidError, bodyOf } from "@/lib/aid-route";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    const b = await bodyOf(request);
    return NextResponse.json(await closeAidReport(auth, id, b.action, b.reason));
  } catch (err) {
    return aidError(err);
  }
}
