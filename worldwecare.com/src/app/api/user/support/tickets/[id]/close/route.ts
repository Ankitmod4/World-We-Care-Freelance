/** POST /api/user/support/tickets/[id]/close — the member says it's sorted. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { closeMyTicket } from "@/lib/support";
import { supportError } from "@/lib/support-route";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    return NextResponse.json(await closeMyTicket(auth.id, id));
  } catch (err) {
    return supportError(err);
  }
}
