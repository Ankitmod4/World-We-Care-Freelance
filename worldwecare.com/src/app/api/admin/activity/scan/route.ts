/** POST /api/admin/activity/scan → { flagged, newlyOpen, cleared }: check activity now instead of waiting for the hourly run. */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { scanActivity } from "@/lib/activity-monitor";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json(await scanActivity());
}
