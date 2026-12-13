/**
 * The words for unusual activity, shared by /admin/activity and the
 * box on a member's admin page. Types mirror docs/api-types.ts
 * (namespace ActivityMonitor).
 *
 * LITERAL t() CALLS, so the string extractor can find them.
 */

import type { useT } from "@/components/site/locale-context";

type T = ReturnType<typeof useT>;

export type SignalKind = "REPORTED" | "BLOCKED" | "STRANGERS" | "NEW_AND_BUSY" | "BANNED_WORDS" | "REFUNDS" | "QUICK_PAYOUT";
export interface Signal {
  kind: SignalKind;
  count: number;
  weight: number;
}
export type FlagStatus = "OPEN" | "REVIEWED";
export interface Flag {
  id: string;
  user: {
    id: string;
    displayName: string;
    email: string;
    avatarUrl: string | null;
    createdAt: string;
    lastLoginAt: string | null;
    isActive: boolean;
    suspendedUntil: string | null;
  };
  score: number;
  signals: Signal[];
  status: FlagStatus;
  firstSeenAt: string;
  lastSeenAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
  reviewNote: string | null;
}
export type Rule = { windowDays?: number; accountDays?: number; min: number; weight: number };
export interface ListResponse {
  status: FlagStatus | "ALL";
  counts: Record<FlagStatus, number>;
  total: number;
  page: number;
  perPage: number;
  lastScanAt: string | null;
  rules: Record<SignalKind, Rule>;
  items: Flag[];
}
export interface ScanResponse {
  flagged: number;
  newlyOpen: number;
  cleared: number;
}

export const SIGNAL_KINDS: readonly SignalKind[] = [
  "REPORTED",
  "BLOCKED",
  "STRANGERS",
  "NEW_AND_BUSY",
  "BANNED_WORDS",
  "REFUNDS",
  "QUICK_PAYOUT",
];

/** One signal as a sentence: "Reported by 4 members this week". */
export function signalText(t: T, s: Signal): string {
  const count = s.count.toLocaleString();
  switch (s.kind) {
    case "REPORTED":
      return t("admin.activity.sigReported", "Reported by {count} members this week", { count });
    case "BLOCKED":
      return t("admin.activity.sigBlocked", "Blocked by {count} members this week", { count });
    case "STRANGERS":
      return t("admin.activity.sigStrangers", "Started {count} new conversations in a day", { count });
    case "NEW_AND_BUSY":
      return t("admin.activity.sigNewAndBusy", "{count} posts and comments in their first 3 days", { count });
    case "BANNED_WORDS":
      return t("admin.activity.sigBannedWords", "{count} posts held for banned words this week", { count });
    case "REFUNDS":
      return t("admin.activity.sigRefunds", "{count} of their donations refunded or disputed this month", { count });
    case "QUICK_PAYOUT":
      return s.count > 1
        ? t("admin.activity.sigQuickPayoutMany", "Asked for a payout within 2 weeks of joining ({count} times)", { count })
        : t("admin.activity.sigQuickPayout", "Asked for a payout within 2 weeks of joining");
    default:
      return String((s as Signal).kind);
  }
}

/** One rule from the server, in plain words, for "How this works". */
export function ruleText(t: T, kind: SignalKind, r: Rule): string {
  const min = r.min.toLocaleString();
  const days = (r.windowDays ?? 0).toLocaleString();
  const accountDays = (r.accountDays ?? 0).toLocaleString();
  switch (kind) {
    case "REPORTED":
      return t(
        "admin.activity.ruleReported",
        "Things they posted or sent were reported by {min} or more different members in {days} days.",
        { min, days },
      );
    case "BLOCKED":
      return t("admin.activity.ruleBlocked", "{min} or more members blocked them in {days} days.", { min, days });
    case "STRANGERS":
      return r.windowDays === 1
        ? t("admin.activity.ruleStrangersDay", "They started {min} or more new conversations in 24 hours.", { min })
        : t("admin.activity.ruleStrangers", "They started {min} or more new conversations in {days} days.", { min, days });
    case "NEW_AND_BUSY":
      return t(
        "admin.activity.ruleNewAndBusy",
        "Their account is under {accountDays} days old and they already wrote {min} or more posts and comments.",
        { min, accountDays },
      );
    case "BANNED_WORDS":
      return t(
        "admin.activity.ruleBannedWords",
        "{min} or more of their confessions or help requests were held for banned words in {days} days.",
        { min, days },
      );
    case "REFUNDS":
      return t(
        "admin.activity.ruleRefunds",
        "{min} or more of their donations were refunded or disputed in {days} days.",
        { min, days },
      );
    case "QUICK_PAYOUT":
      return t(
        "admin.activity.ruleQuickPayout",
        "They asked for a payout within {accountDays} days of joining (looking back {days} days).",
        { accountDays, days },
      );
    default:
      return String(kind);
  }
}

/** "+3" next to a signal: how much it adds to the score. */
export function pointsText(t: T, weight: number): string {
  return weight === 1
    ? t("admin.activity.pointOne", "+1 point")
    : t("admin.activity.points", "+{n} points", { n: weight.toLocaleString() });
}
