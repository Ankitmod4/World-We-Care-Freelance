/**
 * Finance reports (docs/features/finance-reports.md): what came in, what
 * was refunded, what was paid out and what the platform kept, for any
 * date range, with CSV exports for the accountant.
 *
 * Money in = donations and course fees that were paid (SUCCEEDED,
 * REFUNDED or DISPUTED), dated by when they were paid.
 * Money out = payouts marked PAID, dated by when they were paid.
 * The platform's income is the payout fee taken at withdrawal (the
 * standing arrangement, question 1.1), plus anything given to World We
 * Care itself (donations with no recipient).
 *
 * Only real money is counted once the site runs on live keys: test-card
 * donations and test payouts are left out, exactly as balances do.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { donationMoneyFilter, getPaymentSettings, isLiveMoney, isLivePayout } from "./payments";

export class ReportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReportError";
  }
}

export type GroupBy = "day" | "week" | "month";
const DAY = 86_400_000;
const MAX_DAYS = 400;

/** "YYYY-MM-DD" (UTC) → Date at 00:00 UTC, or null. */
function parseDay(v: string | null | undefined): Date | null {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** The range [from, to] inclusive of whole UTC days. Defaults to the last 30 days. */
export function resolveRange(fromRaw?: string | null, toRaw?: string | null): { from: Date; to: Date; toExclusive: Date } {
  const today = parseDay(iso(new Date()))!;
  const to = parseDay(toRaw) ?? today;
  const from = parseDay(fromRaw) ?? new Date(to.getTime() - 29 * DAY);
  if (from > to) throw new ReportError("The start date is after the end date.");
  if ((to.getTime() - from.getTime()) / DAY > MAX_DAYS) throw new ReportError(`Choose a range of at most ${MAX_DAYS} days.`);
  return { from, to, toExclusive: new Date(to.getTime() + DAY) };
}

function bucketOf(d: Date, by: GroupBy): string {
  if (by === "month") return d.toISOString().slice(0, 7);
  if (by === "week") {
    // ISO week starting Monday, labelled by its Monday.
    const day = (d.getUTCDay() + 6) % 7;
    return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day)));
  }
  return iso(d);
}

function buckets(from: Date, to: Date, by: GroupBy): string[] {
  const out: string[] = [];
  for (let t = from.getTime(); t <= to.getTime(); t += DAY) {
    const k = bucketOf(new Date(t), by);
    if (out[out.length - 1] !== k) out.push(k);
  }
  return out;
}

type Cause = "course_fee" | "course" | "campaign" | "event" | "member" | "platform";

function causeOf(d: { purpose: string; courseId: string | null; campaignId: string | null; eventId: string | null; recipientUserId: string | null }): Cause {
  if (d.purpose === "COURSE_FEE") return "course_fee";
  if (d.courseId) return "course";
  if (d.campaignId) return "campaign";
  if (d.eventId) return "event";
  return d.recipientUserId ? "member" : "platform";
}

async function moneyWhere(): Promise<{ donations: Prisma.DonationWhereInput; live: boolean; currency: string }> {
  const s = await getPaymentSettings();
  const live = isLiveMoney(s);
  return { donations: donationMoneyFilter(live), live, currency: s.currency };
}

export async function financeReport(q: { from?: string | null; to?: string | null; groupBy?: string | null }) {
  const { from, to, toExclusive } = resolveRange(q.from, q.to);
  const by: GroupBy = q.groupBy === "week" || q.groupBy === "month" ? q.groupBy : "day";
  const money = await moneyWhere();

  const [donations, payouts] = await Promise.all([
    prisma.donation.findMany({
      where: { ...money.donations, status: { in: ["SUCCEEDED", "REFUNDED", "DISPUTED"] }, succeededAt: { gte: from, lt: toExclusive } },
      select: {
        grossCents: true, stripeFeeCents: true, netCents: true, refundedCents: true, status: true, purpose: true,
        courseId: true, campaignId: true, eventId: true, recipientUserId: true, recipientNameSnapshot: true, succeededAt: true,
      },
    }),
    prisma.payout.findMany({
      where: { status: "PAID", paidAt: { gte: from, lt: toExclusive } },
      select: { amountCents: true, feeCents: true, netCents: true, paidAt: true, methodSnapshot: true },
    }),
  ]);
  const realPayouts = payouts.filter((p) => (money.live ? isLivePayout(p.methodSnapshot) : true));

  const totals = { count: 0, grossCents: 0, stripeFeeCents: 0, netCents: 0, refundedCents: 0, disputedCount: 0 };
  const byCause: Record<Cause, { count: number; grossCents: number }> = {
    course_fee: { count: 0, grossCents: 0 },
    course: { count: 0, grossCents: 0 },
    campaign: { count: 0, grossCents: 0 },
    event: { count: 0, grossCents: 0 },
    member: { count: 0, grossCents: 0 },
    platform: { count: 0, grossCents: 0 },
  };
  const keys = buckets(from, to, by);
  const series = new Map(keys.map((k) => [k, { period: k, count: 0, grossCents: 0, refundedCents: 0, payoutCents: 0, payoutFeeCents: 0 }]));
  const recipients = new Map<string, { userId: string; name: string; count: number; netCents: number }>();

  for (const d of donations) {
    totals.count += 1;
    totals.grossCents += d.grossCents;
    totals.stripeFeeCents += d.stripeFeeCents;
    // "Credited" leaves out what a dispute took back.
    if (d.status !== "DISPUTED") totals.netCents += d.netCents;
    totals.refundedCents += d.refundedCents;
    if (d.status === "DISPUTED") totals.disputedCount += 1;
    const c = byCause[causeOf(d)];
    c.count += 1;
    c.grossCents += d.grossCents;
    const s = d.succeededAt ? series.get(bucketOf(d.succeededAt, by)) : undefined;
    if (s) {
      s.count += 1;
      s.grossCents += d.grossCents;
      s.refundedCents += d.refundedCents;
    }
    // Disputed money was taken back by the bank: nobody was credited with it.
    if (d.recipientUserId && d.status !== "DISPUTED") {
      const r = recipients.get(d.recipientUserId) ?? { userId: d.recipientUserId, name: d.recipientNameSnapshot ?? "Member", count: 0, netCents: 0 };
      r.count += 1;
      r.netCents += d.netCents - Math.min(d.refundedCents, d.netCents);
      recipients.set(d.recipientUserId, r);
    }
  }
  const out = { count: 0, amountCents: 0, feeCents: 0, netCents: 0 };
  for (const p of realPayouts) {
    out.count += 1;
    out.amountCents += p.amountCents;
    out.feeCents += p.feeCents;
    out.netCents += p.netCents;
    const s = p.paidAt ? series.get(bucketOf(p.paidAt, by)) : undefined;
    if (s) {
      s.payoutCents += p.netCents;
      s.payoutFeeCents += p.feeCents;
    }
  }

  return {
    range: { from: iso(from), to: iso(to), groupBy: by },
    currency: money.currency,
    /** True when live keys are in use; test-card money is left out then (and vice versa). */
    liveMoney: money.live,
    moneyIn: totals,
    byCause,
    payouts: out,
    platform: {
      /** The payout fee kept at withdrawal. */
      payoutFeesCents: out.feeCents,
      /** Given to World We Care itself (no recipient), less refunds. */
      directDonationsCents: donations
        .filter((d) => !d.recipientUserId)
        .reduce((n, d) => n + d.netCents - Math.min(d.refundedCents, d.netCents), 0),
    },
    series: [...series.values()],
    topRecipients: [...recipients.values()].sort((a, b) => b.netCents - a.netCents).slice(0, 10),
  };
}

/* ── CSV ─────────────────────────────────────────────────────── */

/** Quote a cell, and defuse spreadsheet formulas (=, +, -, @ at the start). */
function cell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const money2 = (cents: number) => (cents / 100).toFixed(2);

function toCsv(header: string[], rows: unknown[][]): string {
  return [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

export async function donationsCsv(q: { from?: string | null; to?: string | null }): Promise<{ filename: string; csv: string }> {
  const { from, to, toExclusive } = resolveRange(q.from, q.to);
  const money = await moneyWhere();
  const rows = await prisma.donation.findMany({
    where: { ...money.donations, status: { in: ["SUCCEEDED", "REFUNDED", "DISPUTED"] }, succeededAt: { gte: from, lt: toExclusive } },
    orderBy: { succeededAt: "asc" },
    select: {
      id: true, succeededAt: true, status: true, purpose: true, courseId: true, campaignId: true, eventId: true,
      recipientUserId: true, recipientNameSnapshot: true, donorNameSnapshot: true, isAnonymous: true, causeTitleSnapshot: true,
      grossCents: true, stripeFeeCents: true, netCents: true, refundedCents: true, currency: true, stripePaymentIntentId: true,
    },
  });
  const csv = toCsv(
    ["id", "paid_at_utc", "status", "type", "cause", "cause_title", "recipient", "donor", "gross", "stripe_fee", "net_credited", "refunded", "currency", "stripe_payment_intent"],
    rows.map((d) => [
      d.id,
      d.succeededAt?.toISOString() ?? "",
      d.status,
      d.purpose === "COURSE_FEE" ? "course fee" : "donation",
      causeOf(d),
      d.causeTitleSnapshot ?? "",
      d.recipientUserId ? (d.recipientNameSnapshot ?? "Member") : "World We Care",
      d.isAnonymous ? "Anonymous" : (d.donorNameSnapshot ?? ""),
      money2(d.grossCents),
      money2(d.stripeFeeCents),
      money2(d.netCents),
      money2(d.refundedCents),
      d.currency.toUpperCase(),
      d.stripePaymentIntentId ?? "",
    ]),
  );
  return { filename: `donations_${iso(from)}_${iso(to)}.csv`, csv };
}

export async function payoutsCsv(q: { from?: string | null; to?: string | null }): Promise<{ filename: string; csv: string }> {
  const { from, to, toExclusive } = resolveRange(q.from, q.to);
  const money = await moneyWhere();
  const rows = (
    await prisma.payout.findMany({
      where: { status: "PAID", paidAt: { gte: from, lt: toExclusive } },
      orderBy: { paidAt: "asc" },
      select: {
        id: true, requestedAt: true, paidAt: true, userNameSnapshot: true, amountCents: true, feeCents: true, netCents: true,
        currency: true, methodSnapshot: true,
      },
    })
  ).filter((p) => (money.live ? isLivePayout(p.methodSnapshot) : true));
  const csv = toCsv(
    ["id", "requested_at_utc", "paid_at_utc", "member", "amount", "platform_fee", "paid_to_member", "currency", "method"],
    rows.map((p) => {
      const m = (p.methodSnapshot && typeof p.methodSnapshot === "object" ? p.methodSnapshot : {}) as Record<string, unknown>;
      return [
        p.id,
        p.requestedAt.toISOString(),
        p.paidAt?.toISOString() ?? "",
        p.userNameSnapshot,
        money2(p.amountCents),
        money2(p.feeCents),
        money2(p.netCents),
        p.currency.toUpperCase(),
        // The method type only: never the account details.
        typeof m.type === "string" ? m.type : "",
      ];
    }),
  );
  return { filename: `payouts_${iso(from)}_${iso(to)}.csv`, csv };
}
