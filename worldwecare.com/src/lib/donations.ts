/**
 * Taking donations, and turning Stripe's word for it into ledger rows.
 *
 * The money lands in WorldWeCare's own Stripe account and is earmarked
 * for a recipient, who withdraws it later. Nothing here credits a
 * balance until Stripe says the payment succeeded — a PENDING row is a
 * record that a checkout was started, and counts for nothing.
 */

import { isCavalryVerified } from "./broadcast-rules";
import { verifiedKinds } from "./verifications";
import { courseFeeRefunded, courseFeeRestored, fulfillCoursePurchase, prepareCoursePurchase } from "./courses";
import { createUserNotification } from "./notifications";
import { EducationError } from "./teachers";
import type { DonationStatus, Prisma } from "@prisma/client";
import type Stripe from "stripe";
import { prisma } from "./db";
import { getStripe } from "./stripe";
import { logAdminAction } from "./admin-action-log";
import { notifyDonationReceived, sendDonationReceipt } from "./payment-notify";
import { donationMoneyFilter, formatCents, getPaymentSettings, isLiveMoney } from "./payments";
import { aidDonationTarget } from "./aid-donation-target";

export interface CheckoutInput {
  amountCents: number;
  /** Who the money is for. Null credits WorldWeCare itself. */
  recipientUserId?: string | null;
  campaignId?: string | null;
  /** Donating against an event credits that event's host. */
  eventId?: string | null;
  /**
   * Donating against a live broadcast credits whoever is
   * broadcasting. Only while they are actually ON — see below.
   */
  liveStreamId?: string | null;
  /**
   * A course: a donation to its teacher (purpose DONATION, if the course
   * accepts them), or buying a place (purpose COURSE_FEE: the amount is
   * the course's price, the buyer must be signed in, and `courseLearner`
   * says who is enrolled once it is paid).
   */
  courseId?: string | null;
  /** A Rescue request by a verified organisation: credits the organisation (aid-donation-target.ts). */
  aidRequestId?: string | null;
  purpose?: "DONATION" | "COURSE_FEE";
  courseLearner?: string | null;
  parentConsent?: boolean;
  donorUserId?: string | null;
  donorEmail?: string | null;
  message?: string | null;
  isAnonymous?: boolean;
  /** Where Stripe sends the donor afterwards. */
  successUrl: string;
  cancelUrl: string;
}

export interface CheckoutResult {
  donationId: string;
  url: string;
}

/**
 * Create the pending row, then the Stripe session.
 *
 * In that order on purpose: the row carries our id into the session's
 * metadata, so a webhook that arrives before the browser redirects
 * back still knows exactly which donation it belongs to.
 */
/**
 * Did Stripe definitely refuse this request, or do we simply not know?
 *
 * `card_error`, `invalid_request_error`, `authentication_error` and
 * `rate_limit_error` all mean Stripe received the request and declined
 * it — nothing was created. A connection error or an API error means
 * the request may well have succeeded and we lost the answer.
 *
 * The distinction decides whether a donation row may be written off.
 */
function isDefiniteStripeRejection(err: unknown): boolean {
  const type = (err as { type?: string } | null)?.type;
  return (
    type === "StripeCardError" ||
    type === "StripeInvalidRequestError" ||
    type === "StripeAuthenticationError" ||
    type === "StripePermissionError" ||
    type === "StripeRateLimitError" ||
    type === "StripeIdempotencyError"
  );
}

/**
 * A reason the donor is allowed to see.
 *
 * Everything else thrown out of `createCheckout` — a Stripe SDK error,
 * a Prisma error — is internal, and the route must not reflect it to
 * an anonymous caller. Marking the donor-facing ones explicitly is
 * what lets it tell them apart.
 */
export class DonationRefused extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DonationRefused";
  }
}

export async function createCheckout(input: CheckoutInput): Promise<CheckoutResult> {
  const settings = await getPaymentSettings();
  if (!settings.enabled) {
    throw new DonationRefused(input.purpose === "COURSE_FEE" ? "Payments aren't switched on yet." : "Donations aren't switched on yet.");
  }

  // A course fee is checked first, because it decides the amount: the
  // course's price, never a number from the client.
  let courseFee: Awaited<ReturnType<typeof prepareCoursePurchase>> | null = null;
  if (input.purpose === "COURSE_FEE") {
    if (!input.courseId) throw new DonationRefused("Choose a course.");
    if (!input.donorUserId) throw new DonationRefused("Sign in to buy a place on a course.");
    try {
      courseFee = await prepareCoursePurchase(input.courseId, { id: input.donorUserId }, {
        learner: input.courseLearner,
        parentConsent: input.parentConsent,
      });
    } catch (err) {
      if (err instanceof EducationError) throw new DonationRefused(err.message);
      throw err;
    }
    input = { ...input, amountCents: courseFee.priceCents };
  }

  // The amount is re-validated here even though the UI limits it: an
  // amount is the one field where a crafted request costs real money.
  const amount = Math.trunc(input.amountCents);
  if (!Number.isFinite(amount) || amount < settings.minDonationCents) {
    throw new DonationRefused(
      `The smallest donation is ${(settings.minDonationCents / 100).toFixed(2)} ${settings.currency.toUpperCase()}.`,
    );
  }
  if (amount > settings.maxDonationCents) {
    throw new DonationRefused(
      `The largest single donation is ${(settings.maxDonationCents / 100).toFixed(2)} ${settings.currency.toUpperCase()}.`,
    );
  }

  // One cause per donation. Two together let one of them name the cause
  // while the other chose who was paid — somebody else's campaign, the
  // sender's own event.
  if ([input.campaignId, input.eventId, input.liveStreamId, input.courseId, input.aidRequestId].filter(Boolean).length > 1) {
    throw new DonationRefused("Choose one thing to donate to.");
  }

  // An event decides its own recipient: the host. Trusting a
  // client-supplied recipientUserId alongside an eventId would let
  // anyone point a donation for someone else's event at their own
  // account.
  let recipientUserId = input.recipientUserId ?? null;
  let causeTitle: string | null = null;
  let campaignId: string | null = null;

  // Same rule as events, for the same reason. An unchecked campaignId
  // went into the ledger verbatim, so anyone could file a donation
  // under any campaign — including a draft one — while crediting
  // themselves. Nothing aggregates by campaign yet; the index exists
  // for when something does, and it should not be attacker-writable
  // by then.
  if (input.campaignId) {
    const campaign = await prisma.campaign.findUnique({
      where: { id: input.campaignId },
      select: { id: true, title: true, status: true, groupId: true },
    });
    // A group's mission asks for people, not money (lib/groups.ts).
    if (!campaign || campaign.status !== "PUBLISHED" || campaign.groupId) {
      throw new DonationRefused("That campaign isn't accepting donations.");
    }
    campaignId = campaign.id;
    causeTitle = campaign.title;
    // Campaign money is the charity's. Keeping the recipient the caller
    // sent let a donor file a gift under a campaign and have it land on
    // their own balance.
    recipientUserId = null;
  }

  /*
    A LIVE STREAM, LIKE AN EVENT, DECIDES ITS OWN RECIPIENT.

    It would have been less code to hand the client a
    `recipientUserId` and point it at the broadcaster — the recipient
    is validated either way. It is not the recipient that needs
    guarding, it is the CAUSE: a donation filed with a bare recipient
    and no cause is a row that cannot later be told apart from any
    other payment to that person, in the ledger, in their payout
    statement, or in the donor's own history. Resolving it here gets
    the broadcast's title onto the record, and gets it from the
    database rather than from whatever the page chose to send.

    ONLY WHILE THE STREAM IS LIVE. `IDLE` is somebody still setting
    up and `ENDED` is over; in both cases the tip jar is out but
    nobody is there, which is the same reason an event stops taking
    money once it is cancelled or past.
  */
  if (input.liveStreamId) {
    const stream = await prisma.liveStream.findUnique({
      where: { id: input.liveStreamId },
      select: {
        id: true,
        title: true,
        status: true,
        ownerUserId: true,
        category: { select: { donationsVerifiedOnly: true } },
      },
    });
    if (!stream || stream.status !== "LIVE") {
      throw new DonationRefused("That broadcast isn't accepting donations.");
    }
    // Cavalry categories take donations only for verified first
    // responders and rescue organisations (docs/features/cavalry.md).
    // A team broadcast (no owner) is the charity's own and is allowed.
    if (stream.category?.donationsVerifiedOnly && stream.ownerUserId) {
      const kinds = await verifiedKinds(stream.ownerUserId);
      if (!isCavalryVerified(kinds)) {
        throw new DonationRefused(
          "Donations here go only to verified first responders and rescue organisations.",
        );
      }
    }
    causeTitle = stream.title;
    // No owner means the team is broadcasting — the money is the
    // charity's, exactly as with a team-created event.
    recipientUserId = stream.ownerUserId;
  }

  // A Rescue request: its verified organisation is paid, whatever the client said.
  let aidRequestId: string | null = null;
  if (input.aidRequestId && !courseFee) {
    const target = await aidDonationTarget(input.aidRequestId);
    if (!target.ok) throw new DonationRefused(target.reason);
    aidRequestId = target.aidRequestId;
    causeTitle = target.causeTitle;
    recipientUserId = target.recipientUserId;
  }

  // A course: the teacher is paid, whatever the client said.
  if (input.courseId) {
    const course = await prisma.course.findFirst({
      where: { OR: [{ id: input.courseId }, { slug: input.courseId }] },
      select: { id: true, title: true, status: true, teacherId: true, acceptsDonations: true },
    });
    if (!course || course.status !== "PUBLISHED") {
      throw new DonationRefused("That course isn't taking payments.");
    }
    if (!courseFee && !course.acceptsDonations) {
      throw new DonationRefused("This teacher isn't taking donations for this course.");
    }
    input = { ...input, courseId: course.id };
    causeTitle = courseFee ? `Course: ${course.title}` : course.title;
    recipientUserId = course.teacherId;
  }

  if (input.eventId) {
    const event = await prisma.event.findUnique({
      where: { id: input.eventId },
      select: { id: true, title: true, status: true, hostUserId: true, startsAt: true, endsAt: true },
    });
    if (!event || event.status !== "APPROVED") {
      throw new DonationRefused("That event isn't accepting donations.");
    }
    // Over is over, whatever the page was showing. The event page hides
    // the button once `endsAt ?? startsAt` has passed — the same rule
    // RSVPs use — but a tab left open overnight still has it, so the
    // rule is enforced here too, and it is the same rule.
    if ((event.endsAt ?? event.startsAt).getTime() < Date.now()) {
      throw new DonationRefused("That event has ended and isn't accepting donations.");
    }
    causeTitle = event.title;
    // No host means the team created it — the money is the charity's.
    recipientUserId = event.hostUserId;
  }

  // Paying yourself turns a card payment into a withdrawal.
  if (recipientUserId && recipientUserId === input.donorUserId) {
    throw new DonationRefused("You can't donate to yourself.");
  }

  // Confirm the recipient is a real, active account before taking
  // anyone's money on their behalf.
  let recipientName: string | null = null;
  if (recipientUserId) {
    const r = await prisma.user.findUnique({
      where: { id: recipientUserId },
      select: { id: true, displayName: true, isActive: true, bannedAt: true },
    });
    if (!r || !r.isActive || r.bannedAt) {
      throw new DonationRefused("That member can't receive donations right now.");
    }
    recipientName = r.displayName;
  }

  let donorName: string | null = null;
  if (input.donorUserId) {
    const d = await prisma.user.findUnique({
      where: { id: input.donorUserId },
      select: { displayName: true },
    });
    donorName = d?.displayName ?? null;
  }

  const donation = await prisma.donation.create({
    data: {
      grossCents: amount,
      netCents: 0, // set on success, once Stripe's fee is known
      currency: settings.currency,
      donorUserId: input.donorUserId ?? null,
      donorNameSnapshot: donorName,
      donorEmail: input.donorEmail?.trim()?.slice(0, 320) || null,
      isAnonymous: !!input.isAnonymous,
      message: input.message?.trim()?.slice(0, 500) || null,
      recipientUserId,
      recipientNameSnapshot: recipientName,
      campaignId,
      eventId: input.eventId ?? null,
      causeTitleSnapshot: causeTitle,
      purpose: courseFee ? "COURSE_FEE" : "DONATION",
      courseId: input.courseId ?? null,
      aidRequestId,
      courseLearnerKey: courseFee?.learnerKey ?? null,
      status: "PENDING",
    },
    select: { id: true },
  });

  /*
    THE CANCEL URL GETS THE DONATION ID, because Stripe substitutes
    `{CHECKOUT_SESSION_ID}` into `success_url` and nothing at all into
    `cancel_url`. Without it the cancelled page has no way to know
    what was being paid for, and offered everybody "Back to events"
    regardless — including people who had just backed out of a
    campaign.

    The id identifies a row that has taken no money and may never;
    the page reads it only to choose a link, and shows no amount, no
    donor and no recipient.
  */
  const cancelUrl = `${input.cancelUrl}${input.cancelUrl.includes("?") ? "&" : "?"}d=${donation.id}`;

  const stripe = await getStripe();
  // Everything from here to the session id being written back is
  // wrapped: the row already exists, so anything Stripe refuses would
  // otherwise leave it PENDING with no session id, forever. That row
  // is indistinguishable from one legitimately waiting on a webhook,
  // which turns a failed attempt into a phantom "uncredited donation"
  // in every report. A failure is marked FAILED and re-thrown.
  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        success_url: input.successUrl,
        cancel_url: cancelUrl,
        // A course place: the page lapses after 30 minutes (Stripe's minimum),
        // so an abandoned one can't be paid later on top of a newer one.
        ...(courseFee ? { expires_at: Math.floor(Date.now() / 1000) + 30 * 60 + 30 } : {}),
        customer_email: input.donorEmail || undefined,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: settings.currency,
              unit_amount: amount,
              product_data: {
                // What the donor sees on the Stripe page and on their
                // card statement descriptor — the cause they clicked,
                // not an internal id.
                name: courseFee
                  ? `Course place — ${courseFee.title}`
                  : causeTitle
                  ? `Donation — ${causeTitle}`
                  : recipientName
                    ? `Donation to ${recipientName}`
                    : "Donation to WorldWeCare",
              },
            },
          },
        ],
        // Managed Payments is Stripe's merchant-of-record product, and
        // Stripe now switches it on by default for new accounts. It is
        // the wrong shape for this app in two concrete ways:
        //
        //   1. It requires a product tax code on every line item, which
        //      is how this first surfaced ("the product tax code is
        //      missing"). There is no honest tax code for a donation to
        //      a member — it isn't a product being sold.
        //   2. Under MoR, Stripe is the seller and settles differently.
        //      `applyStripeEvent` reads the real processing fee off the
        //      balance transaction on THIS account, and `payouts.ts`
        //      pays members out of that balance. Neither holds if the
        //      funds never land here as an ordinary charge.
        //
        // Set per session rather than left to the dashboard toggle: the
        // account default can be changed by anyone with dashboard
        // access, and differs between test and live. This makes the
        // behaviour a property of the code.
        managed_payments: { enabled: false },
        metadata: { donationId: donation.id },
        // Repeated on the PaymentIntent because refund events carry the
        // intent, not the session, and the handler needs the id there too.
        payment_intent_data: {
          metadata: { donationId: donation.id },
          // Stripe's default finishes the capture in the background, and
          // its real fee isn't known yet when the completed event
          // arrives. Capturing straight away means it is.
          capture_method: "automatic",
        },
      },
      // Stripe-side idempotency: a double-submitted form returns the
      // same session instead of charging twice.
      { idempotencyKey: `donation_${donation.id}` },
    );
  } catch (err) {
    // Only mark FAILED when Stripe DEFINITIVELY refused. A timeout or
    // a dropped connection means we do not know whether the session
    // was created — Stripe may have processed it and the donor may be
    // about to pay. Stamping FAILED there would make the later
    // `checkout.session.completed` land on a row the idempotency guard
    // no longer matches, and a real payment would be silently dropped
    // and logged as a benign replay.
    if (isDefiniteStripeRejection(err)) {
      await prisma.donation
        .updateMany({ where: { id: donation.id, status: "PENDING" }, data: { status: "FAILED", failedAt: new Date() } })
        .catch(() => {});
    }
    throw err;
  }

  await prisma.donation.update({
    where: { id: donation.id },
    data: { stripeSessionId: session.id },
  });

  if (!session.url) {
    // A session with no URL is unusable, so the row must not be left
    // looking like a live attempt either.
    await prisma.donation
      .updateMany({ where: { id: donation.id, status: "PENDING" }, data: { status: "FAILED", failedAt: new Date() } })
      .catch(() => {});
    throw new Error("Stripe didn't return a checkout URL.");
  }
  return { donationId: donation.id, url: session.url };
}

/* ── webhook ─────────────────────────────────────────────────── */

/**
 * Apply one Stripe event.
 *
 * Idempotent by construction: every write is a conditional updateMany
 * that also matches on the status it expects to be leaving. A replayed
 * event therefore updates zero rows instead of crediting twice, which
 * matters because Stripe retries for up to three days and will happily
 * deliver the same event again after a timeout.
 */
export async function applyStripeEvent(event: Stripe.Event): Promise<{ handled: boolean; note: string }> {
  switch (event.type) {
    case "checkout.session.completed":
    // A delayed method (bank debit, some wallets) completes its
    // session UNPAID and settles days later. `handleCompleted`
    // refuses to credit an unpaid session, so without this case the
    // donor is charged, the money arrives, and the row stays PENDING
    // for ever — invisible to the donor and to the balance.
    case "checkout.session.async_payment_succeeded":
      return handleCompleted(event.data.object as Stripe.Checkout.Session);

    case "checkout.session.async_payment_failed":
      return handleAsyncFailed(event.data.object as Stripe.Checkout.Session);

    case "charge.refunded":
      return handleRefund((event.data.object as Stripe.Charge).id);

    // A refund can also change later — most importantly, it can fail
    // (a closed bank account) and the money comes back. Which of these
    // Stripe sends depends on how the donor paid.
    case "charge.refund.updated":
    case "refund.updated":
    case "refund.failed":
      return handleRefund(idOf((event.data.object as Stripe.Refund).charge));

    // Chargebacks. All of them carry the dispute, and all of them are
    // answered from where the dispute stands NOW, so the order they
    // arrive in doesn't matter.
    case "charge.dispute.created":
    case "charge.dispute.updated":
    case "charge.dispute.funds_withdrawn":
    case "charge.dispute.funds_reinstated":
    case "charge.dispute.closed":
      return handleDispute(event.data.object as Stripe.Dispute);

    case "checkout.session.expired":
      return handleExpired(event.data.object as Stripe.Checkout.Session);

    default:
      return { handled: false, note: `Ignored ${event.type}` };
  }
}

async function handleCompleted(s: Stripe.Checkout.Session) {
  const donationId = s.metadata?.donationId ?? null;
  // Unpaid sessions can complete (bank debits settle later). Only paid
  // ones credit anything.
  if (s.payment_status !== "paid") {
    return { handled: false, note: `Session ${s.id} completed but not paid` };
  }

  const settings = await getPaymentSettings();
  const intentId =
    typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id ?? null;

  // Ask Stripe what it actually kept, rather than recomputing a rate
  // that is wrong for Amex, international cards and negotiated pricing.
  let stripeFeeCents = 0;
  let charge: Stripe.Charge | null = null;
  let feeUnknown = false;
  if (intentId) {
    try {
      const stripe = await getStripe();
      const intent = await stripe.paymentIntents.retrieve(intentId, {
        expand: ["latest_charge.balance_transaction"],
      });
      charge = intent.latest_charge as Stripe.Charge | null;
      const bt = charge?.balance_transaction as Stripe.BalanceTransaction | null;
      if (bt && typeof bt.fee === "number") stripeFeeCents = bt.fee;
      else feeUnknown = true;
    } catch {
      // A fee we couldn't read is recorded as 0 rather than guessed —
      // the donation is real and must be credited either way. But in
      // "net" mode that hands the recipient the full gross while
      // Stripe has still taken its cut, so the platform absorbs the
      // difference. Flag it: a silent loss is the thing to avoid.
      stripeFeeCents = 0;
      feeUnknown = true;
    }
  }

  const gross = s.amount_total ?? 0;
  // Commission (PDF 5.2): one rate for course fees, one for donations, both
  // 0% until set in Admin → Payments. The payout fee is separate, at withdrawal.
  const purpose = donationId
    ? (await prisma.donation.findUnique({ where: { id: donationId }, select: { purpose: true } }))?.purpose ?? null
    : null;
  const bp = purpose === "COURSE_FEE" ? settings.courseFeeBasisPoints : settings.donationFeeBasisPoints;
  const platformFeeCents = Math.round((gross * bp) / 10_000);
  const netCents = Math.max(
    0,
    (settings.creditRecipient === "net" ? gross - stripeFeeCents : gross) - platformFeeCents,
  );
  const now = new Date();
  const availableAt = new Date(now.getTime() + settings.payoutHoldDays * 86_400_000);

  const data = {
    status: "SUCCEEDED" as const,
    // Already stored at checkout, unless that write was lost — and the
    // balance needs it to tell test money from real.
    stripeSessionId: s.id,
    stripePaymentIntentId: intentId,
    stripeChargeId: charge?.id ?? null,
    stripeFeeCents,
    feeUnknown,
    platformFeeCents,
    netCents,
    succeededAt: now,
    availableAt,
    donorEmail: s.customer_details?.email ?? undefined,
  };

  if (donationId) {
    // The status guard is the idempotency: a replay finds nothing PENDING.
    // FAILED is included deliberately. It is OUR conclusion, reached
    // when a create call errored; `checkout.session.completed` is
    // Stripe's, and Stripe is the authority on whether it was paid. A
    // row we wrote off after a timeout is rescued here rather than
    // becoming a real payment nobody was credited for. A genuine
    // replay still finds SUCCEEDED and updates nothing.
    const res = await prisma.donation.updateMany({
      where: { id: donationId, status: { in: ["PENDING", "FAILED"] } },
      data,
    });
    // A refund that reached us before this event had no credit to take
    // back. The charge says whether there was one. Done on a replay too,
    // in case the first attempt stopped right here.
    if (charge && charge.amount_refunded > 0) await applyRefund(donationId, charge);
    if (res.count === 0) {
      return { handled: true, note: `Donation ${donationId} already settled — replay ignored` };
    }
    // Only on the transition, never on a replay: the status guard above
    // is what stops Stripe's retries sending the receipt three times.
    // Both are best-effort and swallow their own errors — a failed
    // email must not make this handler throw, or Stripe would retry an
    // event that has already been applied.
    await sendDonationReceipt(donationId);
    await notifyDonationReceived(donationId);
    // A course fee enrols the learner. Best-effort like the receipt: a
    // failure here must not make Stripe retry an event already applied;
    // the Finance Admin can see the paid fee and enrol by hand.
    await fulfillCoursePurchase(donationId).catch((err) => console.error("[donations] course enrolment failed", err));
    return { handled: true, note: `Donation ${donationId} credited ${netCents}` };
  }

  // No metadata — a payment made outside this flow. Record it against
  // nobody rather than dropping it, so the money is at least visible.
  const existing = await prisma.donation.findFirst({
    where: { stripeSessionId: s.id },
    select: { id: true },
  });
  if (existing) return { handled: true, note: `Session ${s.id} already recorded` };
  await prisma.donation.create({
    data: {
      ...data,
      grossCents: gross,
      currency: s.currency ?? settings.currency,
      donorEmail: s.customer_details?.email ?? null,
    },
  });
  return { handled: true, note: `Recorded unattributed session ${s.id}` };
}

/** Take back the refunded share of what the recipient was credited.
 *  False when the donation hasn't been credited yet. */
async function applyRefund(donationId: string, charge: Stripe.Charge): Promise<boolean> {
  const donation = await prisma.donation.findUnique({
    where: { id: donationId },
    select: { grossCents: true, netCents: true, refundedAt: true },
  });
  if (!donation) return true;

  // Stripe reports a running total, so this is a set, not an increment
  // — a second partial refund would otherwise double-count. A failed
  // refund leaves that total, and setting it puts the credit back.
  //
  // The clawback is proportional: refunding half a donation should take
  // back half of what was credited, not half of what the donor paid,
  // because Stripe's fee was never credited in the first place.
  const refunded = charge.amount_refunded ?? 0;
  const share = donation.grossCents > 0 ? refunded / donation.grossCents : 0;
  const data = {
    refundedCents: Math.min(donation.netCents, Math.round(donation.netCents * share)),
    refundedAt: refunded > 0 ? donation.refundedAt ?? new Date() : null,
  };

  const res = await prisma.donation.updateMany({
    where: { id: donationId, status: { in: ["SUCCEEDED", "REFUNDED"] } },
    data: { ...data, status: refunded > 0 ? "REFUNDED" : "SUCCEEDED" },
  });
  // A FULLY refunded course fee ends the place it paid for (question 1.5:
  // the Finance Admin decides refunds). A partial refund keeps the place.
  // A refund that failed (the total went back to 0) gives the place back.
  if (res.count > 0 && refunded >= donation.grossCents) await courseFeeRefunded(donationId, "refund").catch(() => undefined);
  if (res.count > 0 && refunded === 0) await courseFeeRestored(donationId).catch(() => undefined);
  if (res.count > 0 && refunded > 0 && !(await prisma.donation.count({ where: { id: donationId, refundReason: { not: null } } }))) {
    await prisma.donation.update({ where: { id: donationId }, data: { refundReason: "Refunded from the Stripe dashboard." } }).catch(() => undefined);
  }
  if (res.count > 0) return true;

  // A disputed donation keeps its status — REFUNDED counts toward the
  // balance and the platform does not hold this money. The amount is
  // still written down, so winning the dispute gives back only the part
  // that wasn't refunded.
  const disputed = await prisma.donation.updateMany({
    where: { id: donationId, status: "DISPUTED" },
    data,
  });
  return disputed.count > 0;
}

async function handleRefund(chargeId: string | null) {
  if (!chargeId) return { handled: false, note: "Refund with no charge" };
  // Read fresh: two refunds can arrive in the wrong order, and the
  // older event carries the older total.
  const stripe = await getStripe();
  const charge = await stripe.charges.retrieve(chargeId);

  const donationId = await donationForCharge(charge);
  if (!donationId) return { handled: false, note: `No donation for charge ${chargeId}` };
  if (!(await applyRefund(donationId, charge))) throw new NotCreditedYet(donationId);
  return { handled: true, note: `Donation ${donationId} refunded to ${charge.amount_refunded}` };
}

/** A delayed payment that never settled. Frees the row rather than
 *  leaving it PENDING for ever. */
async function handleAsyncFailed(s: Stripe.Checkout.Session) {
  const res = await prisma.donation.updateMany({
    where: { stripeSessionId: s.id, status: "PENDING" },
    data: { status: "FAILED", failedAt: new Date() },
  });
  return { handled: res.count > 0, note: `Async payment failed for session ${s.id}` };
}

/**
 * A refund or dispute arrived before the payment it belongs to.
 *
 * Stripe does not promise an order. Thrown so the webhook answers 500
 * and Stripe sends the event again: answering 200 threw it away, and
 * the payment event then credited money that had already gone back.
 */
class NotCreditedYet extends Error {
  constructor(donationId: string) {
    super(`Donation ${donationId} isn't credited yet — waiting for Stripe to resend`);
    this.name = "NotCreditedYet";
  }
}

const idOf = (v: string | { id: string } | null | undefined): string | null =>
  typeof v === "string" ? v : v?.id ?? null;

/**
 * Find the donation a charge belongs to.
 *
 * The two Stripe ids are only stored once the payment is credited. Our
 * own id is on the charge from the start (copied from the payment
 * intent), so that one finds a donation still waiting to be credited.
 */
async function donationForCharge(charge: Stripe.Charge): Promise<string | null> {
  const intentId = idOf(charge.payment_intent);
  const ours = charge.metadata?.donationId;
  const row = await prisma.donation.findFirst({
    where: {
      OR: [
        { stripeChargeId: charge.id },
        ...(intentId ? [{ stripePaymentIntentId: intentId }] : []),
        ...(ours ? [{ id: ours }] : []),
      ],
    },
    select: { id: true },
  });
  return row?.id ?? null;
}

/**
 * A chargeback was opened, changed, or resolved.
 *
 * While the bank holds the money the donation is DISPUTED, which takes
 * it out of `balanceFor` at once, so a member can't withdraw money the
 * platform no longer has. When the money is back, so is the credit.
 *
 * AN INQUIRY IS NOT A DISPUTE. The `warning_*` statuses are a bank
 * asking a question, and no money moves. They used to reverse the
 * credit, and since an inquiry closes as `warning_closed` and never as
 * `won`, the member never got it back.
 */
async function handleDispute(d: Stripe.Dispute) {
  const chargeId = idOf(d.charge);
  if (!chargeId) return { handled: false, note: `Dispute ${d.id} has no charge` };
  const stripe = await getStripe();
  const donationId = await donationForCharge(await stripe.charges.retrieve(chargeId));
  if (!donationId) return { handled: false, note: `No donation for dispute ${d.id}` };

  // Where it stands now, not when the event was written. A restricted
  // key may not be allowed to read disputes; the event is next best.
  const { status } = await stripe.disputes.retrieve(d.id).catch(() => d);

  if (status === "warning_needs_response" || status === "warning_under_review") {
    return { handled: true, note: `Inquiry ${d.id} on donation ${donationId} — no money taken` };
  }

  if (status === "won" || status === "warning_closed") {
    // Two writes, so the refund figure is judged by the database at
    // that moment rather than by one read a little earlier.
    const back = { id: donationId, status: "DISPUTED" as const };
    const [part, full] = await prisma.$transaction([
      prisma.donation.updateMany({ where: { ...back, refundedCents: { gt: 0 } }, data: { status: "REFUNDED" } }),
      prisma.donation.updateMany({ where: back, data: { status: "SUCCEEDED" } }),
    ]);
    // Won: a course place the dispute paused comes back.
    if (part.count + full.count > 0) await courseFeeRestored(donationId).catch(() => undefined);
    return {
      handled: true,
      note: part.count + full.count > 0
        ? `Dispute ${d.id} ${status} — donation ${donationId} credit restored`
        : `Dispute ${d.id} ${status} — donation ${donationId} had nothing to restore`,
    };
  }

  const res = await prisma.donation.updateMany({
    where: { id: donationId, status: { in: ["SUCCEEDED", "REFUNDED"] } },
    data: { status: "DISPUTED", disputedAt: new Date() },
  });
  // The bank took the money back: the course place it paid for pauses.
  if (res.count > 0) await courseFeeRefunded(donationId, "dispute").catch(() => undefined);
  if (res.count > 0) return { handled: true, note: `Donation ${donationId} DISPUTED (${status}), credit reversed` };

  const already = await prisma.donation.count({ where: { id: donationId, status: "DISPUTED" } });
  if (!already) throw new NotCreditedYet(donationId);
  return { handled: true, note: `Donation ${donationId} already disputed` };
}

async function handleExpired(s: Stripe.Checkout.Session) {
  const res = await prisma.donation.updateMany({
    where: { stripeSessionId: s.id, status: "PENDING" },
    data: { status: "FAILED", failedAt: new Date() },
  });
  return { handled: res.count > 0, note: `Expired session ${s.id}` };
}

/* ── reading ─────────────────────────────────────────────────── */

export interface DonationRow {
  id: string;
  grossCents: number;
  netCents: number;
  /**
   * What was refunded, as the reader sees it: for the person who PAID, the
   * money that went back to them (on the scale of `grossCents`); for the
   * person who RECEIVED it, what was taken back from their credit (on the
   * scale of `netCents`). Stored, it is always the second.
   */
  refundedCents: number;
  currency: string;
  status: string;
  message: string | null;
  isAnonymous: boolean;
  recipientName: string | null;
  donorName: string | null;
  causeTitle: string | null;
  /** DONATION, or COURSE_FEE for a place bought on a course. */
  purpose: "DONATION" | "COURSE_FEE";
  createdAt: string;
  succeededAt: string | null;
  availableAt: string | null;
}

/**
 * `shape` is the ONLY thing that turns a Donation row into something
 * that leaves the server, and it takes an audience for a reason.
 *
 * "Give without showing my name" used to be honoured by the JSX
 * alone: the donor's real name was serialised into the recipient's
 * page payload and simply not rendered. Anyone who opened devtools —
 * or read the JSON from `/api/user/donations` — saw it. Anonymity
 * that a Network tab undoes is not anonymity.
 *
 * The donor's OWN history is the exception: they may see their own
 * name on their own giving, anonymous or not.
 */
type Audience = "donor" | "recipient";

const shape = (audience: Audience) => (d: {
  id: string; grossCents: number; netCents: number; refundedCents: number;
  currency: string; status: string; message: string | null; isAnonymous: boolean;
  recipientNameSnapshot: string | null; donorNameSnapshot: string | null;
  causeTitleSnapshot: string | null; purpose: "DONATION" | "COURSE_FEE";
  createdAt: Date; succeededAt: Date | null; availableAt: Date | null;
}): DonationRow => ({
  id: d.id,
  grossCents: d.grossCents,
  netCents: d.netCents,
  refundedCents:
    audience === "donor"
      ? d.netCents > 0 ? Math.min(d.grossCents, Math.round((d.grossCents * d.refundedCents) / d.netCents)) : 0
      : d.refundedCents,
  currency: d.currency,
  status: d.status,
  message: d.message,
  isAnonymous: d.isAnonymous,
  recipientName: d.recipientNameSnapshot,
  // Redacted here, not in the component. See the note above `shape`.
  donorName: audience === "recipient" && d.isAnonymous ? null : d.donorNameSnapshot,
  causeTitle: d.causeTitleSnapshot,
  purpose: d.purpose,
  createdAt: d.createdAt.toISOString(),
  succeededAt: d.succeededAt?.toISOString() ?? null,
  availableAt: d.availableAt?.toISOString() ?? null,
});

const ROW_SELECT = {
  id: true, grossCents: true, netCents: true, refundedCents: true, currency: true,
  status: true, message: true, isAnonymous: true, recipientNameSnapshot: true,
  donorNameSnapshot: true, causeTitleSnapshot: true, purpose: true, createdAt: true,
  succeededAt: true, availableAt: true,
} as const;

/** Test gifts disappear from every list and total once real money is on. */
const currentMoney = async () => donationMoneyFilter(isLiveMoney(await getPaymentSettings()));

/** What the donor gave. PENDING rows are hidden — an abandoned checkout
 *  in someone's giving history is confusing and means nothing. */
export async function listGiven(userId: string, take = 50): Promise<DonationRow[]> {
  const rows = await prisma.donation.findMany({
    // DISPUTED is listed but never counted — `balanceFor` is what
    // decides what can be withdrawn, and it excludes it. Hiding the
    // row instead would make money silently disappear from a member's
    // history with no explanation.
    where: { donorUserId: userId, status: { in: ["SUCCEEDED", "REFUNDED", "DISPUTED"] }, ...(await currentMoney()) },
    orderBy: { createdAt: "desc" },
    take: Math.min(200, take),
    select: ROW_SELECT,
  });
  return rows.map(shape("donor"));
}

/** What the member received. */
export async function listReceived(userId: string, take = 50): Promise<DonationRow[]> {
  const rows = await prisma.donation.findMany({
    where: { recipientUserId: userId, status: { in: ["SUCCEEDED", "REFUNDED", "DISPUTED"] }, ...(await currentMoney()) },
    orderBy: { createdAt: "desc" },
    take: Math.min(200, take),
    select: ROW_SELECT,
  });
  return rows.map(shape("recipient"));
}


/* ── admin ────────────────────────────────────────────────────────
 *
 * Money going out had a queue; money coming in had nothing at all —
 * no list, no totals, no way to see a donation, and so no way to
 * notice that a webhook outage had stranded every payment in PENDING.
 * The `@@index([status, createdAt])` on Donation was added for this
 * and had no query behind it.
 */

export interface AdminDonationRow {
  id: string;
  status: string;
  grossCents: number;
  netCents: number;
  stripeFeeCents: number;
  refundedCents: number;
  feeUnknown: boolean;
  currency: string;
  message: string | null;
  isAnonymous: boolean;
  donorName: string | null;
  donorEmail: string | null;
  donorUserId: string | null;
  recipientName: string | null;
  recipientUserId: string | null;
  causeTitle: string | null;
  eventId: string | null;
  campaignId: string | null;
  stripeSessionId: string | null;
  stripePaymentIntentId: string | null;
  createdAt: string;
  succeededAt: string | null;
  availableAt: string | null;
  disputedAt: string | null;
  /** DONATION, or COURSE_FEE for a place on a course (PDF 5.3, "course payment records"). */
  purpose: "DONATION" | "COURSE_FEE";
  courseId: string | null;
  refundReason: string | null;
  /** A paid course fee whose place isn't active: refund it, or Enrol by hand. */
  needsEnrolment: boolean;
}

export async function listAllDonations(
  opts: { status?: string; q?: string; take?: number; purpose?: string; page?: number } = {},
): Promise<AdminDonationRow[]> {
  const where: Prisma.DonationWhereInput = {
    // No session id means Stripe was never reached; still worth seeing.
    AND: [{ OR: [await currentMoney(), { stripeSessionId: null }] }],
  };
  if (opts.status && opts.status !== "ALL") where.status = opts.status as DonationStatus;
  if (opts.purpose === "COURSE_FEE" || opts.purpose === "DONATION") where.purpose = opts.purpose;

  const q = opts.q?.trim();
  if (q) {
    where.OR = [
      // Our own reference (receipts, support tickets) finds the row too.
      { id: q },
      { donorNameSnapshot: { contains: q } },
      { donorEmail: { contains: q } },
      { recipientNameSnapshot: { contains: q } },
      { causeTitleSnapshot: { contains: q } },
      // Paste a Stripe id straight from the dashboard and find the row.
      { stripeSessionId: { contains: q } },
      { stripePaymentIntentId: { contains: q } },
    ];
  }

  const rows = await prisma.donation.findMany({
    where,
    orderBy: { createdAt: "desc" },
    // Paged (PDF 5.3 / 7.7): the list no longer stops at the newest 50.
    skip: opts.page && opts.page > 1 ? (opts.page - 1) * Math.min(200, opts.take ?? 50) : 0,
    take: Math.min(200, opts.take ?? 50),
    select: {
      id: true, status: true, grossCents: true, netCents: true, stripeFeeCents: true,
      refundedCents: true, feeUnknown: true, currency: true, message: true,
      isAnonymous: true, donorNameSnapshot: true, donorEmail: true, donorUserId: true,
      recipientNameSnapshot: true, recipientUserId: true, causeTitleSnapshot: true,
      eventId: true, campaignId: true, stripeSessionId: true, stripePaymentIntentId: true,
      createdAt: true, succeededAt: true, availableAt: true, disputedAt: true,
      purpose: true, courseId: true, refundReason: true, courseLearnerKey: true,
    },
  });
  // Paid course fees with no active place behind them.
  const fees = rows.filter((d) => d.purpose === "COURSE_FEE" && d.status === "SUCCEEDED");
  const placed = new Set(
    fees.length
      ? (
          await prisma.courseEnrollment.findMany({
            where: { paidDonationId: { in: fees.map((d) => d.id) }, status: "ACTIVE" },
            select: { paidDonationId: true },
          })
        ).map((e) => e.paidDonationId)
      : [],
  );

  return rows.map((d) => ({
    id: d.id,
    status: d.status,
    grossCents: d.grossCents,
    netCents: d.netCents,
    stripeFeeCents: d.stripeFeeCents,
    refundedCents: d.refundedCents,
    feeUnknown: d.feeUnknown,
    currency: d.currency,
    message: d.message,
    isAnonymous: d.isAnonymous,
    // The admin DOES see the name behind an anonymous gift — they have
    // to be able to answer a refund request or a complaint — but the
    // row is flagged so it is never repeated back to the recipient.
    donorName: d.donorNameSnapshot,
    donorEmail: d.donorEmail,
    donorUserId: d.donorUserId,
    recipientName: d.recipientNameSnapshot,
    recipientUserId: d.recipientUserId,
    causeTitle: d.causeTitleSnapshot,
    eventId: d.eventId,
    campaignId: d.campaignId,
    stripeSessionId: d.stripeSessionId,
    stripePaymentIntentId: d.stripePaymentIntentId,
    createdAt: d.createdAt.toISOString(),
    succeededAt: d.succeededAt?.toISOString() ?? null,
    availableAt: d.availableAt?.toISOString() ?? null,
    disputedAt: d.disputedAt?.toISOString() ?? null,
    purpose: d.purpose,
    courseId: d.courseId,
    refundReason: d.refundReason,
    needsEnrolment: d.purpose === "COURSE_FEE" && d.status === "SUCCEEDED" && !placed.has(d.id),
  }));
}

export interface DonationTotals {
  byStatus: Record<string, { count: number; grossCents: number; netCents: number }>;
  /** Money actually taken, net of refunds and chargebacks. */
  collectedCents: number;
  /** What Stripe kept, across everything that succeeded. */
  stripeFeesCents: number;
  /** Rows credited without a readable fee — a silent cost if ignored. */
  feeUnknownCount: number;
  /** Started and never resolved. A rising number means the webhook is down. */
  strandedCount: number;
}

/** What donors gave, less what went back to them. Test money never counts. */
async function keptTotals(where: Prisma.DonationWhereInput): Promise<{ cents: number; count: number }> {
  const [whole, refunded] = await Promise.all([
    prisma.donation.aggregate({ where: { ...where, status: "SUCCEEDED" }, _sum: { grossCents: true }, _count: { _all: true } }),
    prisma.donation.findMany({
      where: { ...where, status: "REFUNDED" },
      select: { grossCents: true, netCents: true, refundedCents: true },
    }),
  ]);
  const left = refunded.map(keptCents).filter((c) => c > 0);
  return { cents: (whole._sum.grossCents ?? 0) + left.reduce((a, b) => a + b, 0), count: whole._count._all + left.length };
}

/** `refundedCents` is the recipient's share, so scale it back up to the gift. */
export function keptCents(d: { grossCents: number; netCents: number; refundedCents: number }): number {
  return d.netCents > 0 ? Math.round(d.grossCents * (1 - d.refundedCents / d.netCents)) : 0;
}

/** For a campaign's page. Null until somebody has given. */
export async function campaignRaised(campaignId: string): Promise<{ cents: number; currency: string; donations: number } | null> {
  const [money, settings] = await Promise.all([currentMoney(), getPaymentSettings()]);
  const t = await keptTotals({ campaignId, currency: settings.currency, ...money });
  return t.count ? { cents: t.cents, currency: settings.currency, donations: t.count } : null;
}

/**
 * Send a whole donation back to the donor. Stripe refunds whatever is left
 * of it and refuses a second time, so a double press is harmless. The
 * ledger is updated from the charge, exactly as the webhook does it.
 */
export async function refundDonation(
  id: string,
  adminId: string,
  opts: { amountCents?: number | null; reason?: string | null } = {},
): Promise<void> {
  const d = await prisma.donation.findUnique({ where: { id } });
  if (!d) throw new Error("That donation isn't there any more.");
  if (d.status === "DISPUTED") throw new Error("The donor's bank is already taking this back. Answer the dispute in Stripe instead.");
  if ((d.status !== "SUCCEEDED" && d.status !== "REFUNDED") || !d.stripePaymentIntentId) {
    throw new Error("This donation was never paid, so there's nothing to refund.");
  }
  const left = keptCents(d);
  if (left <= 0) throw new Error("This donation has already been refunded.");
  // Part of it (PDF 5.3, "refund management"), or all that is left.
  const amount = opts.amountCents ?? null;
  if (amount !== null && (!Number.isInteger(amount) || amount < 1 || amount > left)) {
    throw new Error(`Refund between ${formatCents(1, d.currency)} and ${formatCents(left, d.currency)}.`);
  }
  const reason = typeof opts.reason === "string" && opts.reason.trim() ? opts.reason.trim().slice(0, 1000) : null;
  if (!reason) throw new Error("Give a reason. The person who paid will see it.");

  // Recorded first, so the webhook's copy of the refund keeps it.
  await prisma.donation.update({ where: { id }, data: { refundReason: reason } });
  const stripe = await getStripe();
  try {
    const refund = await stripe.refunds.create({
      payment_intent: d.stripePaymentIntentId,
      ...(amount !== null ? { amount } : {}),
      metadata: { donationId: id, adminId },
    });
    const chargeId = idOf(refund.charge);
    if (chargeId) await applyRefund(id, await stripe.charges.retrieve(chargeId));
  } catch (err) {
    console.error("[donations] refund failed:", err);
    throw new Error("Stripe didn't accept the refund. Check this payment in your Stripe dashboard.");
  }
  await logAdminAction({
    adminId,
    action: "DONATION_REFUNDED",
    targetUserId: d.recipientUserId,
    reason,
    meta: { donationId: id, grossCents: d.grossCents, refundCents: amount ?? left, currency: d.currency },
  });
  // The person who paid hears what came back, and why.
  if (d.donorUserId) {
    await createUserNotification({
      userId: d.donorUserId,
      type: "DONATION_RECEIVED",
      title: `${formatCents(amount ?? left, d.currency)} was refunded to you`,
      body: `Reason: ${reason}. It can take 5 to 10 days to reach your account.`,
      actionUrl: "/settings/donations",
    }).catch(() => undefined);
  }
}

export async function donationTotals(): Promise<DonationTotals> {
  const money = await currentMoney();
  const kept = await keptTotals(money);
  const [rows, feeUnknownCount, strandedCount] = await Promise.all([
    prisma.donation.groupBy({
      by: ["status"],
      where: money,
      _count: { _all: true },
      _sum: { grossCents: true, netCents: true, refundedCents: true, stripeFeeCents: true },
    }),
    prisma.donation.count({ where: { feeUnknown: true, ...money } }),
    // PENDING with a session means Stripe was reached and nothing came
    // back — the shape a missing webhook makes. Only once Stripe's own
    // 24-hour expiry has passed: before that it may simply be a checkout
    // someone left open (its expiry event marks it FAILED).
    prisma.donation.count({
      where: { status: "PENDING", createdAt: { lt: new Date(Date.now() - 25 * 3600_000) }, ...money },
    }),
  ]);

  const byStatus: DonationTotals["byStatus"] = {};
  const collectedCents = kept.cents;
  let stripeFeesCents = 0;
  for (const r of rows) {
    byStatus[r.status] = {
      count: r._count._all,
      grossCents: r._sum.grossCents ?? 0,
      netCents: r._sum.netCents ?? 0,
    };
    // DISPUTED and FAILED money is not money the platform has.
    if (r.status === "SUCCEEDED" || r.status === "REFUNDED") {
      stripeFeesCents += r._sum.stripeFeeCents ?? 0;
    }
  }
  return { byStatus, collectedCents, stripeFeesCents, feeUnknownCount, strandedCount };
}
