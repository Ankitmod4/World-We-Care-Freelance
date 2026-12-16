/**
 * GET /api/user/messages/alerts?after=<cursor> — new incoming messages
 * for the website's pop-ups while it's open. Muted threads, declined
 * requests and blocked people are left out.
 *
 * Without `after`: { messages: [], cursor } — the point to start from,
 * so opening the site doesn't replay old messages. Then pass the
 * returned `cursor` back each time.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { incomingSince } from "@/lib/dm";
import { parseCursor } from "@/lib/cursor";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const after = parseCursor(new URL(request.url).searchParams.get("after"));
  return NextResponse.json(await incomingSince(auth.id, after));
}
