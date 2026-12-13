/**
 * GET  /api/user/support/tickets — my requests, newest activity first, with `unread` for team replies.
 * POST /api/user/support/tickets — { kind: SUPPORT|COMPLAINT|DISPUTE|APPEAL, category?, subject, body,
 *      targetType?, targetId? } → 201. An APPEAL needs a decision from GET /api/user/support/appealable;
 *      a DISPUTE may name one of my payments (targetId = donation id). See src/lib/support.ts.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { createTicket, listMyTickets } from "@/lib/support";
import { bodyOf, supportError } from "@/lib/support-route";
import { tooFast } from "@/lib/spam-guard";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ tickets: await listMyTickets(auth.id) });
}

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "submission");
  if (slow) return slow;
  try {
    return NextResponse.json(await createTicket(auth, await bodyOf(request)), { status: 201 });
  } catch (err) {
    return supportError(err);
  }
}
