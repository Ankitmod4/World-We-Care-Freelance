/**
 * Unusual activity (ActivityMonitor in api-types): each signal as a sentence
 * built from its `count`, for the activity screen and the member screen's card.
 * A kind the app doesn't know yet (a newer server) falls back to its humanized name.
 */
import { getT } from "@/lib/i18n";
import type { ActivityMonitor } from "@/types/api-types";

export const SIGNAL_EMOJI: Record<ActivityMonitor.SignalKind, string> = {
  REPORTED: "🚩",
  BLOCKED: "🚫",
  STRANGERS: "💬",
  NEW_AND_BUSY: "⚡",
  BANNED_WORDS: "🤐",
  REFUNDS: "💳",
  QUICK_PAYOUT: "💸",
};

/** { kind: "REPORTED", count: 4 } → "Reported by 4 members this week" (translated). */
export function signalText(s: ActivityMonitor.Signal): string {
  const t = getT();
  const count = s.count;
  switch (s.kind) {
    case "REPORTED":
      return t.plural("mobile.admin.activity.signal.reported", count, { one: "Reported by {count} member this week", other: "Reported by {count} members this week" });
    case "BLOCKED":
      return t.plural("mobile.admin.activity.signal.blocked", count, { one: "Blocked by {count} member this week", other: "Blocked by {count} members this week" });
    case "STRANGERS":
      return t.plural("mobile.admin.activity.signal.strangers", count, { one: "Started {count} new conversation in a day", other: "Started {count} new conversations in a day" });
    case "NEW_AND_BUSY":
      return t.plural("mobile.admin.activity.signal.newAndBusy", count, { one: "{count} post or comment in their first 3 days", other: "{count} posts and comments in their first 3 days" });
    case "BANNED_WORDS":
      return t.plural("mobile.admin.activity.signal.bannedWords", count, { one: "{count} post held for banned words this week", other: "{count} posts held for banned words this week" });
    case "REFUNDS":
      return t.plural("mobile.admin.activity.signal.refunds", count, { one: "{count} of their donations refunded or disputed this month", other: "{count} of their donations refunded or disputed this month" });
    case "QUICK_PAYOUT":
      return t("mobile.admin.activity.signal.quickPayout", "Asked for a payout within 2 weeks of joining");
    default: {
      const kind = String((s as { kind: string }).kind).replace(/_/g, " ").toLowerCase();
      return `${kind.charAt(0).toUpperCase()}${kind.slice(1)} (${t.number(count)})`;
    }
  }
}

/** Emoji for a signal; a kind the app doesn't know gets a plain marker. */
export function signalEmoji(kind: string): string {
  return (SIGNAL_EMOJI as Record<string, string | undefined>)[kind] ?? "•";
}
