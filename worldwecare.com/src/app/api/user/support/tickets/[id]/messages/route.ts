/** POST /api/user/support/tickets/[id]/messages — { body }. Reopens a resolved request. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { replyToMyTicket } from "@/lib/support";
import { bodyOf, supportError } from "@/lib/support-route";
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
    return NextResponse.json(await replyToMyTicket(auth, id, b.body));
  } catch (err) {
    return supportError(err);
  }
}
