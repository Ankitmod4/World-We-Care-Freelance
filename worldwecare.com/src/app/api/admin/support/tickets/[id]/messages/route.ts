/**
 * POST /api/admin/support/tickets/[id]/messages — { body, internal?, status? }.
 * A reply is shown to the member as "<first name> from World We Care" and notifies them; it sets
 * WAITING_MEMBER unless `status` says RESOLVED, CLOSED or OPEN. `internal: true` is a staff-only note.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { replyAsAdmin } from "@/lib/support";
import { bodyOf, supportError } from "@/lib/support-route";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    return NextResponse.json(await replyAsAdmin(auth, id, await bodyOf(request)));
  } catch (err) {
    return supportError(err);
  }
}
