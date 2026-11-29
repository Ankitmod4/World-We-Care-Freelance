/**
 * Money helpers that mirror the server (worldwecare.com/src/lib/money.ts) so
 * what the app previews is exactly what the server will compute.
 * Money is always integer cents; fees are basis points (100 bp = 1%).
 */
import { statusColors } from "@/theme";
import type { PlacesMoney as PM } from "@/types/api-types";

/** 12345 → "$123.45" for USD, otherwise "123.45 EUR" (same as the web's formatCents). */
export function money(cents: number, currency = "usd"): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(cents));
  const whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const body = `${whole}.${String(abs % 100).padStart(2, "0")}`;
  return currency.toLowerCase() === "usd" ? `${sign}$${body}` : `${sign}${body} ${currency.toUpperCase()}`;
}

/** Whole amounts without the ".00" (preset chips: "$5", "$25"). */
export function moneyShort(cents: number, currency = "usd"): string {
  const full = money(cents, currency);
  return cents % 100 === 0 ? full.replace(".00", "") : full;
}

/**
 * "12.34" / "12" / "$1,234.56" → cents, or null when ambiguous. A comma is only
 * a thousands separator in full groups of three ("10,5" is refused rather than
 * guessed), and at most two decimals are allowed.
 */
export function parseAmountToCents(raw: string): number | null {
  const trimmed = raw.trim().replace(/[$\s]/g, "");
  if (!trimmed) return null;
  if (trimmed.includes(",") && !/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(trimmed)) return null;
  const clean = trimmed.replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const [whole = "0", frac = ""] = clean.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

/** Server's splitFee: fee = round(amount × bp / 10000), net = amount − fee. */
export function splitFee(amountCents: number, basisPoints: number): { feeCents: number; netCents: number } {
  const amount = Math.max(0, Math.trunc(amountCents));
  const bp = Math.max(0, Math.min(10_000, Math.trunc(basisPoints)));
  const feeCents = Math.round((amount * bp) / 10_000);
  return { feeCents, netCents: amount - feeCents };
}

/** 100 → "1%", 250 → "2.5%". */
export function percentFromBp(bp: number): string {
  return `${(bp / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}%`;
}

export function shortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export interface StatusMeta {
  label: string;
  color: string;
}

export function donationStatusMeta(s: PM.DonationStatus): StatusMeta {
  switch (s) {
    case "SUCCEEDED":
      return { label: "Completed", color: statusColors.success };
    case "PENDING":
      return { label: "Processing", color: statusColors.warning };
    case "REFUNDED":
      return { label: "Refunded", color: statusColors.neutral };
    case "DISPUTED":
      return { label: "Disputed", color: statusColors.danger };
    case "FAILED":
      return { label: "Failed", color: statusColors.danger };
  }
}

export function payoutStatusMeta(s: PM.PayoutStatus): StatusMeta {
  switch (s) {
    case "REQUESTED":
      return { label: "Requested", color: statusColors.warning };
    case "APPROVED":
      return { label: "Approved", color: statusColors.gold };
    case "PAID":
      return { label: "Paid", color: statusColors.success };
    case "REJECTED":
      return { label: "Rejected", color: statusColors.danger };
    case "CANCELLED":
      return { label: "Cancelled", color: statusColors.neutral };
  }
}

export const METHOD_META: Record<PM.PayoutMethodType, { label: string; emoji: string }> = {
  PAYPAL: { label: "PayPal", emoji: "🅿️" },
  BANK: { label: "Bank transfer", emoji: "🏦" },
  WISE: { label: "Wise", emoji: "🌍" },
  CHECK: { label: "Posted cheque", emoji: "✉️" },
};

/** Normalises the config union so screens read one shape. */
export interface DonationsConfig {
  enabled: boolean;
  minCents: number;
  maxCents: number;
  currency: string;
}

export function normalizeConfig(c: PM.DonationsConfigResponse | undefined): DonationsConfig {
  const full = c && "minCents" in c ? c : null;
  return {
    enabled: !!c?.enabled,
    minCents: full?.minCents ?? 100,
    maxCents: full?.maxCents ?? 500_000,
    currency: full?.currency ?? "usd",
  };
}
