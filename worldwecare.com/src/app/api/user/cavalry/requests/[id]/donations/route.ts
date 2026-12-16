/**
 * GET /api/user/cavalry/requests/[id]/donations → AidGiftSummary
 *   { requestId, totalCents, currency, count, items: [{ id, amountCents, currency, status, donorName, message, createdAt }] }
 * The gifts towards one Rescue request, for the verified organisation
 * that posted it; anyone else gets a 404. Anonymous donors stay anonymous.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { aidRequestGifts } from "@/lib/aid-donations";
import { aidError } from "@/lib/aid-route";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    return NextResponse.json(await aidRequestGifts(id, auth.id));
  } catch (err) {
    return aidError(err);
  }
}
