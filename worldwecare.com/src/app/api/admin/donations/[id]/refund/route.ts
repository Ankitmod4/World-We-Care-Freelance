/** POST — refund all that's left of a donation, through Stripe. Owners and admins. */
import { NextRequest, NextResponse } from "next/server";
import { requireMoneyAdmin } from "@/lib/admin-auth";
import { refundDonation } from "@/lib/donations";
import { publicError } from "@/lib/public-error";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireMoneyAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    await refundDonation(id, auth.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "The refund didn't go through.") }, { status: 400 });
  }
}
