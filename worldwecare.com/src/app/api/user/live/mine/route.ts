/** GET — my own streams, whether I can start another, and the default visibility for a new one. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { listMine, whyNotAllowed } from "@/lib/live-streams";
import { getMediamtxConfig } from "@/lib/mediamtx";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const [streams, blocked, config] = await Promise.all([
    listMine(auth.id),
    whyNotAllowed(auth.id),
    getMediamtxConfig(),
  ]);
  return NextResponse.json({ streams, blockedReason: blocked, defaultVisibility: config.defaultVisibility });
}
