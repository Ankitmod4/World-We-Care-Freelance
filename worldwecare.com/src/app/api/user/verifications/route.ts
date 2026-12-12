/**
 * GET /api/user/verifications — where the member stands for each kind
 * (first responder, teacher, rescue organisation), plus the file limits.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { listMyVerifications, verificationLimits } from "@/lib/verifications";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ items: await listMyVerifications(auth.id), limits: verificationLimits() });
}
