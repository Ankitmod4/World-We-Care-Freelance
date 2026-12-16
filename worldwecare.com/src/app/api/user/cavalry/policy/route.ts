/**
 * GET  → { accepted, acceptedAt } for the signed-in member (accepted:false signed out).
 * POST → accept the Cavalry participation and safety policy now → { accepted: true, acceptedAt }.
 */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, requireUser } from "@/lib/user-auth";
import { acceptCavalryPolicy, hasAcceptedCavalryPolicy } from "@/lib/cavalry-policy";

export const dynamic = "force-dynamic";

export async function GET() {
  const viewer = await getCurrentUser();
  if (!viewer) return NextResponse.json({ accepted: false, acceptedAt: null });
  return NextResponse.json({ accepted: await hasAcceptedCavalryPolicy(viewer.id) });
}

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ accepted: true, acceptedAt: await acceptCavalryPolicy(auth.id) });
}
