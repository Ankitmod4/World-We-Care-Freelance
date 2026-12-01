/** GET /api/user/campaigns/mine — campaigns the member submitted (any status) and the ones they support. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { listOwnSubmittedCampaigns, listSupportedCampaigns } from "@/lib/campaigns";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const [submitted, supported] = await Promise.all([listOwnSubmittedCampaigns(auth.id, 20), listSupportedCampaigns(auth.id, 30)]);
  return NextResponse.json({ submitted, supported });
}
