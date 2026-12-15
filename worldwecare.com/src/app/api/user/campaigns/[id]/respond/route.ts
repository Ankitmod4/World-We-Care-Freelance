/**
 * POST   /api/user/campaigns/[slug]/respond — "I'm coming to help" with a group's mission.
 * DELETE /api/user/campaigns/[slug]/respond — take it back.
 * Group members and verified responders can respond; responses stop once the
 * mission has the responders it asked for (lib/groups.ts, rule 8).
 * (The folder is [id] for the sibling support route; this one takes the slug, like GET.)
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { respondToMission } from "@/lib/groups";
import { tooFast } from "@/lib/spam-guard";

export const dynamic = "force-dynamic";

const MESSAGES = {
  NOT_FOUND: "This mission isn't available.",
  SIGN_IN: "Sign in to respond.",
  OWN: "You're running this mission.",
  NOT_LIVE: "This mission isn't live yet.",
  ENDED: "This mission has ended.",
  FULL: "This mission already has all the responders it asked for.",
  NOT_ELIGIBLE: "Join the group, or get verified as a responder, to respond to this mission.",
} as const;

async function handle(request: NextRequest, params: Promise<{ id: string }>, want: boolean) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "react");
  if (slow) return slow;
  const { id: slug } = await params;
  const result = await respondToMission(slug, auth.id, want);
  if (result.ok) return NextResponse.json(result);
  const status = result.error === "NOT_FOUND" ? 404 : result.error === "NOT_ELIGIBLE" || result.error === "OWN" ? 403 : 409;
  return NextResponse.json({ error: MESSAGES[result.error], code: result.error }, { status });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(request, params, true);
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(request, params, false);
}
