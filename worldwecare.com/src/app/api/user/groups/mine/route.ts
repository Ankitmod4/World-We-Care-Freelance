/** GET /api/user/groups/mine — groups the member belongs to, including their own pending ones. */
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/user-auth";
import { listMyGroups } from "@/lib/groups";

export const dynamic = "force-dynamic";

export async function GET() {
  const viewer = await getCurrentUser();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const groups = await listMyGroups(viewer.id);
  return NextResponse.json({ groups }, { headers: { "Cache-Control": "no-store" } });
}
