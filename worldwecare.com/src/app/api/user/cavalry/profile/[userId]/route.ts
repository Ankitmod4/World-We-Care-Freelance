/**
 * GET /api/user/cavalry/profile/[userId] → { responder, organization }
 * The "Verified first responder" and "Verified rescue organisation"
 * sections of a member's profile; both null for anyone else (and for
 * someone who blocked the viewer). Only what the Cavalry pages already
 * show publicly: no documents, legal name, date of birth or address.
 * Rules: src/lib/cavalry-profile.ts.
 */
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/user-auth";
import { getCavalryProfile } from "@/lib/cavalry-profile";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const viewer = await getCurrentUser();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(userId)) return NextResponse.json({ responder: null, organization: null });
  return NextResponse.json(await getCavalryProfile(userId, viewer?.id ?? null));
}
