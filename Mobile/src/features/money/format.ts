/**
 * Money helpers that mirror the server (worldwecare.com/src/lib/money.ts) so
 * what the app previews is exactly what the server will compute.
 * Money is always integer cents; fees are basis points (100 bp = 1%).
 */
import { getT, msg, type Msg } from "@/lib/i18n";
import type { statusColors } from "@/theme";
import type { PlacesMoney as PM } from "@/types/api-types";

/**
 * 12345 → "$123.45" for USD, otherwise "123.45 EUR" (same as the web's
 * formatCents), with the digits in the app language ("123,45 EUR" in German).
 * The currency is always the donation's own — never converted.
 */
export function money(cents: number, currency = "usd", wholeOnly = false): string {
  const t = getT();
  const value = Math.trunc(cents) / 100;
  const digits = wholeOnly ? 0 : 2;
  if (currency.toLowerCase() === "usd") {
    return t.number(value, { style: "currency", currency: "USD", minimumFractionDigits: digits, maximumFractionDigits: digits });
  }
  const sign = value < 0 ? "-" : "";
  return `${sign}${t.number(Math.abs(value), { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${currency.toUpperCase()}`;
}

/** Whole amounts without the ".00" (preset chips: "$5", "$25"). */
export function moneyShort(cents: number, currency = "usd"): string {
  return money(cents, currency, cents % 100 === 0);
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
  const t = getT();
  return t("mobile.money.percent", "{value}%", { value: t.number(bp / 100, { maximumFractionDigits: 2 }) });
}

/** Date in the app language ("2 Dec 2026"). */
export function shortDate(iso: string): string {
  return getT().date(iso, { day: "numeric", month: "short", year: "numeric" });
}

export interface StatusMeta {
  /** Translate with `t.msg(meta.label)`. */
  label: Msg;
  /** Status key: resolve at render with `useStatusColors()` (`fill[tone]` for pills, `text[tone]` for text). */
  tone: keyof typeof statusColors;
}

export function donationStatusMeta(s: PM.DonationStatus): StatusMeta {
  switch (s) {
    case "SUCCEEDED":
      return { label: msg("mobile.money.statusCompleted", "Completed"), tone: "success" };
    case "PENDING":
      return { label: msg("mobile.money.statusProcessing", "Processing"), tone: "warning" };
    case "REFUNDED":
      return { label: msg("mobile.money.statusRefunded", "Refunded"), tone: "neutral" };
    case "DISPUTED":
      return { label: msg("mobile.money.statusDisputed", "Disputed"), tone: "danger" };
    case "FAILED":
      return { label: msg("mobile.money.statusFailed", "Failed"), tone: "danger" };
  }
}

export function payoutStatusMeta(s: PM.PayoutStatus): StatusMeta {
  switch (s) {
    case "REQUESTED":
      return { label: msg("mobile.money.statusRequested", "Requested"), tone: "warning" };
    case "APPROVED":
      return { label: msg("mobile.money.statusApproved", "Approved"), tone: "gold" };
    case "PAID":
      return { label: msg("mobile.money.statusPaid", "Paid"), tone: "success" };
    case "REJECTED":
      return { label: msg("mobile.money.statusRejected", "Rejected"), tone: "danger" };
    case "CANCELLED":
      return { label: msg("mobile.money.statusCancelled", "Cancelled"), tone: "neutral" };
  }
}

/** Labels are `msg()`s: translate with `t.msg(METHOD_META[type].label)`. PayPal and Wise are brand names (translators keep them). */
export const METHOD_META: Record<PM.PayoutMethodType, { label: Msg; emoji: string }> = {
  PAYPAL: { label: msg("mobile.money.methodPaypal", "PayPal"), emoji: "🅿️" },
  BANK: { label: msg("mobile.money.methodBank", "Bank transfer"), emoji: "🏦" },
  WISE: { label: msg("mobile.money.methodWise", "Wise"), emoji: "🌍" },
  CHECK: { label: msg("mobile.money.methodCheck", "Posted cheque"), emoji: "✉️" },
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
