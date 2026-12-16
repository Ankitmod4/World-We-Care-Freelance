/**
 * Finance reports: what came in, what was refunded, what was paid out and
 * what the platform kept, for a date range. Needs finance.donations or
 * finance.payouts.
 *
 * The shared api-types have no types for this yet: the shapes below mirror
 * `financeReport()` in worldwecare.com/src/lib/finance-reports.ts. Keep them
 * in step with it.
 *
 * The CSV exports (/api/admin/finance/export) are not downloaded in the app:
 * the screen opens /admin/finance on the website instead.
 */
import { api } from "@/lib/api";

export type FinanceGroupBy = "day" | "week" | "month";

export type FinanceCause = "course_fee" | "course" | "campaign" | "event" | "member" | "platform";

export interface FinanceReportQuery {
  /** "YYYY-MM-DD" (UTC). Defaults to 29 days before `to`. */
  from?: string;
  /** "YYYY-MM-DD" (UTC), inclusive. Defaults to today. At most 400 days after `from`. */
  to?: string;
  groupBy?: FinanceGroupBy;
}

export interface FinanceSeriesPoint {
  /** "YYYY-MM-DD" for day and week (the week's Monday), "YYYY-MM" for month. */
  period: string;
  count: number;
  grossCents: number;
  refundedCents: number;
  /** Paid to members (net of the payout fee). */
  payoutCents: number;
  payoutFeeCents: number;
}

export interface FinanceRecipient {
  userId: string;
  name: string;
  count: number;
  /** Credited to them, less refunds. */
  netCents: number;
}

export interface FinanceReport {
  range: { from: string; to: string; groupBy: FinanceGroupBy };
  currency: string;
  /** True on live keys: test-card money is left out then (and vice versa). */
  liveMoney: boolean;
  moneyIn: {
    count: number;
    grossCents: number;
    stripeFeeCents: number;
    netCents: number;
    refundedCents: number;
    disputedCount: number;
  };
  byCause: Record<FinanceCause, { count: number; grossCents: number }>;
  payouts: { count: number; amountCents: number; feeCents: number; netCents: number };
  platform: {
    /** The payout fee kept at withdrawal. */
    payoutFeesCents: number;
    /** Given to World We Care itself (no recipient), less refunds. */
    directDonationsCents: number;
  };
  series: FinanceSeriesPoint[];
  /** Up to 10, most credited first. */
  topRecipients: FinanceRecipient[];
}

export const financeAdmin = {
  /** 400 {error} for a bad range (start after end, or more than 400 days). */
  report: (q: FinanceReportQuery) => api.get<FinanceReport>("/api/admin/finance/report", { ...q }),
  /** Platform statistics: only the sections the admin's role covers (worldwecare.com/src/lib/platform-stats.ts). */
  statistics: (q: { from: string; to: string }) => api.get<PlatformStats>("/api/admin/statistics", { ...q }),
};

/** GET /api/admin/statistics. `kind: "money"` values are cents. */
export interface PlatformStats {
  from: string;
  to: string;
  currency: string;
  sections: { key: string; title: string; rows: { label: string; value: number; kind?: "count" | "money" }[] }[];
}
