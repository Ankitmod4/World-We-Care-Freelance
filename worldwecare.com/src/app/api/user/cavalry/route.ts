/**
 * GET — the Cavalry hub: Rescue and First Responders live sections,
 * Cavalry chat rooms, verified organisations, the responder count and
 * the emergency number for the viewer's country.
 *
 * Public, like /live. `?country=XX` (ISO2) picks the emergency number
 * for a signed-out visitor; a signed-in member's profile country wins.
 */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/user-auth";
import { getCavalryHub } from "@/lib/cavalry";
import { maybeSweepStreams } from "@/lib/live-streams";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  maybeSweepStreams();
  const viewer = await getCurrentUser();
  const hub = await getCavalryHub({
    viewerId: viewer?.id ?? null,
    countryHint: request.nextUrl.searchParams.get("country"),
  });
  return NextResponse.json(hub);
}
