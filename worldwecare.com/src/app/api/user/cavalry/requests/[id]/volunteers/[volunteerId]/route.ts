/** POST /api/user/cavalry/requests/[id]/volunteers/[volunteerId] — { action: accept|decline }. Author only. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { decideOffer } from "@/lib/aid-requests";
import { aidError, bodyOf } from "@/lib/aid-route";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; volunteerId: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, volunteerId } = await params;
  try {
    const b = await bodyOf(request);
    return NextResponse.json({ item: await decideOffer(id, auth.id, volunteerId, b.action) });
  } catch (err) {
    return aidError(err);
  }
}
