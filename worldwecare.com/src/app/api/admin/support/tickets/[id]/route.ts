/**
 * GET   /api/admin/support/tickets/[id] → { ticket, member, messages (with staff notes), agents, history }.
 * PATCH /api/admin/support/tickets/[id] — { status?, priority?, assignedToId? }. Logged.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getTicketAdmin, updateTicketAdmin } from "@/lib/support";
import { bodyOf, supportError } from "@/lib/support-route";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    return NextResponse.json(await getTicketAdmin(auth, id));
  } catch (err) {
    return supportError(err);
  }
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    return NextResponse.json(await updateTicketAdmin(auth, id, await bodyOf(request)));
  } catch (err) {
    return supportError(err);
  }
}
