/** GET /api/user/petitions/mine — petitions the member started, in any status. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { listMyPetitions } from "@/lib/petitions";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ petitions: await listMyPetitions(auth.id, 30) });
}
