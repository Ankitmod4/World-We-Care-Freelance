/**
 * POST { available: boolean } — a verified first responder's "Available
 * now" switch. On lasts 12 hours, then turns itself off.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { RESPONDER_AVAILABLE_HOURS, setResponderAvailable } from "@/lib/cavalry";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const body = (await request.json().catch(() => null)) as { available?: unknown } | null;
  if (typeof body?.available !== "boolean") {
    return NextResponse.json({ error: "Say whether you are available." }, { status: 400 });
  }
  try {
    const availableUntil = await setResponderAvailable(auth.id, body.available);
    return NextResponse.json({ availableUntil, hours: RESPONDER_AVAILABLE_HOURS });
  } catch {
    return NextResponse.json(
      { error: "Only verified first responders can set this. Apply under Settings → Verification." },
      { status: 403 },
    );
  }
}
