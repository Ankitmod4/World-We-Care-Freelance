/** GET — one group in full, for the review panel (community.groups). */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getAdminGroup } from "@/lib/groups-admin";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const group = await getAdminGroup(id);
  if (!group) return NextResponse.json({ error: "That group isn't there any more." }, { status: 404 });
  return NextResponse.json({ group });
}
