/**
 * POST   /api/user/cavalry/requests/[id]/volunteer — { message? }: offer to help (Rescue) or respond
 *        (First Responders: verified responders only).
 * DELETE /api/user/cavalry/requests/[id]/volunteer — withdraw my offer.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { offerToHelp, withdrawOffer } from "@/lib/aid-requests";
import { aidError, bodyOf } from "@/lib/aid-route";
import { tooFast } from "@/lib/spam-guard";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "comment");
  if (slow) return slow;
  const { id } = await params;
  try {
    const b = await bodyOf(request);
    return NextResponse.json({ item: await offerToHelp(id, auth, b.message) });
  } catch (err) {
    return aidError(err);
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    return NextResponse.json({ item: await withdrawOffer(id, auth.id) });
  } catch (err) {
    return aidError(err);
  }
}
