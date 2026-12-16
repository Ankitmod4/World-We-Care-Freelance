/**
 * GET /api/user/donations/session/[sessionId] — the outcome of a Stripe
 * Checkout session, for the app after the in-app browser closes on
 * /donate/thanks?session_id=… (the web thanks page reads the same row).
 *
 * The session id is an unguessable Stripe token, so guests can look up their
 * own checkout too; only non-identifying fields are returned. `status` is
 * PENDING until the webhook confirms the payment — poll briefly.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { donationReturnTo } from "@/lib/donation-return";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const d = await prisma.donation.findUnique({
    where: { stripeSessionId: sessionId },
    select: { id: true, status: true, grossCents: true, currency: true, recipientNameSnapshot: true, campaignId: true, eventId: true, aidRequestId: true, createdAt: true },
  });
  if (!d) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const returnTo = await donationReturnTo(d);
  return NextResponse.json({
    donation: { id: d.id, status: d.status, amountCents: d.grossCents, currency: d.currency, recipientName: d.recipientNameSnapshot, createdAt: d.createdAt },
    returnTo,
  });
}
