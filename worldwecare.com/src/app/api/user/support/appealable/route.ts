/** GET /api/user/support/appealable — moderation decisions on my content or account that I can appeal. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { listAppealable } from "@/lib/support";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ decisions: await listAppealable(auth.id) });
}
