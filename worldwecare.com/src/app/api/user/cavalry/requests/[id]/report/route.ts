/** POST /api/user/cavalry/requests/[id]/report — { reason: MISLEADING|UNSAFE|PRIVACY|SPAM|OTHER, notes? }. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { reportAidRequest } from "@/lib/aid-requests";
import { aidError, bodyOf } from "@/lib/aid-route";
import { tooFast } from "@/lib/spam-guard";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "report");
  if (slow) return slow;
  const { id } = await params;
  try {
    const b = await bodyOf(request);
    return NextResponse.json(await reportAidRequest(id, auth.id, b.reason, b.notes));
  } catch (err) {
    return aidError(err);
  }
}
