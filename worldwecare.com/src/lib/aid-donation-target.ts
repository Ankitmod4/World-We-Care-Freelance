/**
 * Gifts towards one Rescue request (PDF 3.1: donations go only to
 * verified rescue organisations).
 *
 * A request decides its own recipient, like an event or a broadcast
 * does in createCheckout (donations.ts): the money goes to the account
 * that posted it, and only when that account is a verified rescue
 * organisation, the request is in Rescue, and it is still open. The
 * request's title is filed on the donation as its cause, so receipts,
 * the donor's history and the organisation's ledger all say what it
 * was for.
 *
 * No import of donations.ts, which imports this file.
 */

import type { AidStatus, CavalrySection, VerificationKind } from "@prisma/client";
import { prisma } from "./db";
import { verifiedKinds } from "./verifications";
import { getMasker } from "./banned-words";

const OPEN: AidStatus[] = ["OPEN", "IN_PROGRESS"];

/**
 * Pure: may this request take gifts? Rescue only, still open, posted by
 * a live account that holds an approved ORGANIZATION verification.
 */
export function aidAcceptsDonations(
  r: { section: CavalrySection; status: AidStatus; authorId: string | null },
  author: { active: boolean; kinds: readonly VerificationKind[] } | null,
): boolean {
  return (
    r.section === "RESCUE" &&
    OPEN.includes(r.status) &&
    !!r.authorId &&
    !!author?.active &&
    author.kinds.includes("ORGANIZATION")
  );
}

export type AidDonationTarget =
  | { ok: true; aidRequestId: string; recipientUserId: string; causeTitle: string }
  | { ok: false; reason: string };

/** Who a gift towards this request credits, and the title to file it under. */
export async function aidDonationTarget(aidRequestId: string): Promise<AidDonationTarget> {
  const r = await prisma.aidRequest.findUnique({
    where: { id: aidRequestId },
    select: {
      id: true,
      section: true,
      status: true,
      title: true,
      authorId: true,
      author: { select: { isActive: true, bannedAt: true } },
    },
  });
  if (!r) return { ok: false, reason: "That request isn't accepting donations." };
  const kinds = r.authorId ? await verifiedKinds(r.authorId) : [];
  const author = r.author ? { active: r.author.isActive && !r.author.bannedAt, kinds } : null;
  if (!aidAcceptsDonations(r, author) || !r.authorId) {
    return {
      ok: false,
      reason: OPEN.includes(r.status)
        ? "Donations here go only to verified rescue organisations."
        : "That request isn't accepting donations.",
    };
  }
  // Masked like everywhere else a stranger reads it: the donor's receipt
  // and history show this title.
  const mask = await getMasker();
  return { ok: true, aidRequestId: r.id, recipientUserId: r.authorId, causeTitle: mask(r.title).slice(0, 200) };
}
