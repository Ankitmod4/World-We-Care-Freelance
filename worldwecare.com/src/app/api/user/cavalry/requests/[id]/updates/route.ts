/**
 * POST /api/user/cavalry/requests/[id]/updates — { body }. The author, accepted volunteers, and
 * verified responders and organisations.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { addAidUpdate } from "@/lib/aid-requests";
import { aidError, bodyOf } from "@/lib/aid-route";
import { tooFast } from "@/lib/spam-guard";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "comment");
  if (slow) return slow;
  const { id } = await params;
  try {
    const b = await bodyOf(request);
    return NextResponse.json({ item: await addAidUpdate(id, auth, b.body) }, { status: 201 });
  } catch (err) {
    return aidError(err);
  }
}
