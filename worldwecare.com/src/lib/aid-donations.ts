/**
 * What a verified rescue organisation received towards each of its
 * Rescue requests (Donation.aidRequestId). Only the organisation that
 * posted the request reads this; donors who gave anonymously stay
 * anonymous here too, the same rule as donations.ts `shape`.
 *
 * Test gifts disappear once real money is on, like every other list.
 */

import { prisma } from "./db";
import { keptCents } from "./donations";
import { donationMoneyFilter, getPaymentSettings, isLiveMoney } from "./payments";
import { AidError } from "./aid-requests";

export interface AidGift {
  id: string;
  /** What the donor gave, less anything refunded. */
  amountCents: number;
  currency: string;
  status: string;
  /** Null when they gave anonymously, or gave signed out without a name. */
  donorName: string | null;
  message: string | null;
  createdAt: string;
}

export interface AidGiftSummary {
  requestId: string;
  /** Kept, after refunds. */
  totalCents: number;
  currency: string;
  count: number;
  /** The newest 50. */
  items: AidGift[];
}

const SHOWN = ["SUCCEEDED", "REFUNDED", "DISPUTED"] as const;

/** One request's gifts, for its author only. */
export async function aidRequestGifts(requestId: string, viewerId: string): Promise<AidGiftSummary> {
  const r = await prisma.aidRequest.findUnique({ where: { id: requestId }, select: { id: true, authorId: true, status: true } });
  if (!r || r.status === "REMOVED" || r.authorId !== viewerId) throw new AidError("That request isn't there.", 404);
  const settings = await getPaymentSettings();
  const rows = await prisma.donation.findMany({
    where: {
      aidRequestId: requestId,
      recipientUserId: viewerId,
      status: { in: [...SHOWN] },
      ...donationMoneyFilter(isLiveMoney(settings)),
    },
    orderBy: { createdAt: "desc" },
    take: 500,
    select: {
      id: true, grossCents: true, netCents: true, refundedCents: true, currency: true, status: true,
      isAnonymous: true, donorNameSnapshot: true, message: true, createdAt: true,
    },
  });
  const amount = (d: (typeof rows)[number]) => (d.status === "REFUNDED" ? keptCents(d) : d.grossCents);
  const counted = rows.filter((d) => d.status !== "REFUNDED" || amount(d) > 0);
  return {
    requestId,
    totalCents: counted.reduce((n, d) => n + amount(d), 0),
    currency: rows[0]?.currency ?? settings.currency,
    count: counted.length,
    items: rows.slice(0, 50).map((d) => ({
      id: d.id,
      amountCents: amount(d),
      currency: d.currency,
      status: d.status,
      donorName: d.isAnonymous ? null : d.donorNameSnapshot,
      message: d.message,
      createdAt: d.createdAt.toISOString(),
    })),
  };
}
