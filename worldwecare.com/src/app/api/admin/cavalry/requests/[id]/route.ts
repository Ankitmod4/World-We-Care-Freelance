/** GET /api/admin/cavalry/requests/[id] → { item, updates, volunteers, reports, history, actions }. */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getAidAdmin } from "@/lib/aid-admin";
import { aidError } from "@/lib/aid-route";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    return NextResponse.json(await getAidAdmin(auth, id));
  } catch (err) {
    return aidError(err);
  }
}
