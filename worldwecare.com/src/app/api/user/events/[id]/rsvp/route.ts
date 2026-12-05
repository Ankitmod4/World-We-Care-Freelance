/**
 * POST — set the signed-in member's RSVP. Body `{ going: boolean }`;
 * an empty body flips it (apps from before this existed).
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { toggleRsvp } from "@/lib/events";
import { publicError } from "@/lib/public-error";
import { tooFast } from "@/lib/spam-guard";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "react");
  if (slow) return slow;
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as { going?: unknown };
  try {
    const res = await toggleRsvp(
      id,
      { id: auth.id, displayName: auth.displayName, avatarUrl: auth.avatarUrl },
      typeof body.going === "boolean" ? body.going : undefined,
    );
    return NextResponse.json({ ok: true, ...res });
  } catch (err) {
    const msg = publicError(err, "RSVP failed");
    return NextResponse.json({ error: msg }, { status: msg === "Event not found" ? 404 : 400 });
  }
}
