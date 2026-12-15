/**
 * GET — one Cavalry section's page: `rescue` or `responders`.
 *
 * Public, like the hub. `?country=XX` (ISO2) picks the emergency number
 * and the "in your country" list for a signed-out visitor; a signed-in
 * member's profile country wins.
 */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/user-auth";
import { getCavalrySectionPage } from "@/lib/cavalry";
import { maybeSweepStreams } from "@/lib/live-streams";

export const dynamic = "force-dynamic";

const SECTIONS = { rescue: "RESCUE", responders: "FIRST_RESPONDERS" } as const;

export async function GET(request: NextRequest, { params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const which = SECTIONS[section as keyof typeof SECTIONS];
  if (!which) return NextResponse.json({ error: "Not found" }, { status: 404 });
  maybeSweepStreams();
  const viewer = await getCurrentUser();
  return NextResponse.json(
    await getCavalrySectionPage({
      section: which,
      viewerId: viewer?.id ?? null,
      countryHint: request.nextUrl.searchParams.get("country"),
    }),
  );
}
