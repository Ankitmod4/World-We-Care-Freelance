/** GET /api/user/support/tickets/[id] (id or ref) → { ticket, messages, canReply }. Marks team replies read. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { getMyTicket } from "@/lib/support";
import { supportError } from "@/lib/support-route";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    return NextResponse.json(await getMyTicket(auth.id, id));
  } catch (err) {
    return supportError(err);
  }
}
