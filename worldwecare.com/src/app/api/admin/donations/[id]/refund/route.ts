/**
 * POST — refund a donation or course payment through Stripe: { reason (shown to
 * the payer), amountCents? (part of it; omitted = all that's left) }.
 */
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
  const b = (await request.json().catch(() => ({}))) as { amountCents?: unknown; reason?: unknown };
  try {
    await refundDonation(id, auth.id, {
      amountCents: typeof b.amountCents === "number" ? b.amountCents : null,
      reason: typeof b.reason === "string" ? b.reason : null,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "The refund didn't go through.") }, { status: 400 });
  }
}
