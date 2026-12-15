import { getT, msg, useT, type TFunction } from "@/lib/i18n";
import { useStatusColors, useTheme } from "@/theme";
import type { MessagingLive as M } from "@/types/api-types";
import { GROUP_WINDOW_MS } from "./api";
import type { TimelineMessage } from "./hooks";

export const ANON_NAME = msg("mobile.chat.anonymousMember", "Anonymous member");

export interface TierStyle {
  label: string;
  emoji: string;
  /** #RRGGBB tint for pill fills, borders and accents. */
  color: string;
  /** Readable text colour for the tier on `surface` / its own tint (AA in both schemes). */
  text: string;
  /** Support & crisis rooms get the quieter look. */
  calm: boolean;
}

/** Tier → label, emoji and colour (tokens only). */
export function useTierStyles(): Record<M.ChatTier, TierStyle> {
  const { colors, gold } = useTheme();
  const status = useStatusColors();
  const t = useT();
  return {
    PUBLIC: { label: t("mobile.chat.tierPublic", "Open room"), emoji: "💬", color: gold, text: gold, calm: false },
    SUPPORT: { label: t("mobile.chat.tierSupport", "Support"), emoji: "🌿", color: colors.brand, text: colors.brand, calm: true },
    CRISIS: { label: t("mobile.chat.tierCrisis", "Crisis support"), emoji: "🫶", color: status.fill.danger, text: status.text.danger, calm: true },
    CAVALRY: { label: t("mobile.chat.tierCavalry", "Cavalry"), emoji: "🛡️", color: status.fill.gold, text: status.text.gold, calm: false },
    GROUP: { label: t("mobile.chat.tierGroup", "Group"), emoji: "👥", color: gold, text: gold, calm: false },
  };
}

export const isCalmTier = (t: M.ChatTier) => t === "SUPPORT" || t === "CRISIS";

const HEX = /^#[0-9a-fA-F]{6}$/;
/** The room's own colour when it's a usable #RRGGBB, else the fallback. */
export const roomColor = (c: string | null | undefined, fallback: string) => (c && HEX.test(c) ? c : fallback);

export const roomTitle = (r: { name: string; emoji: string | null }) => r.name;

/** The room's rules text as a list: one rule per line, or per sentence when it's a single paragraph. */
export function roomRules(text: string | null): string[] {
  if (!text) return [];
  const lines = text.split(/\n+/).map((l) => l.replace(/^[-*•\d.)\s]+/, "").trim()).filter(Boolean);
  if (lines.length > 1) return lines;
  return text
    .split(/\.\s+/)
    .map((s) => s.trim().replace(/\.$/, ""))
    .filter(Boolean)
    .map((s) => `${s}.`);
}

/** Anonymous messages never reveal the author, even though the API still sends it (spec privacy note). */
export const displayName = (m: Pick<M.ChatMessage, "isAnonymous" | "authorName">) => (m.isAnonymous ? getT().msg(ANON_NAME) : m.authorName);

const dayKey = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

export function dayLabel(iso: string, now = new Date(), t: TFunction = getT()): string {
  const d = new Date(iso);
  if (dayKey(iso) === dayKey(now.toISOString())) return t("mobile.chat.today", "Today");
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (dayKey(iso) === dayKey(y.toISOString())) return t("mobile.chat.yesterday", "Yesterday");
  return t.date(d, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" as const } : {}),
  });
}

export const clockTime = (iso: string, t: TFunction = getT()) => {
  const d = new Date(iso);
  try {
    return d.toLocaleTimeString(t.locale, { hour: "numeric", minute: "2-digit" });
  } catch {
    return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }
};

export type TimelineRow =
  | { kind: "day"; key: string; label: string }
  | { kind: "msg"; key: string; m: TimelineMessage; first: boolean; last: boolean };

function sameTurn(a: TimelineMessage, b: TimelineMessage): boolean {
  if (a.isAnonymous || b.isAnonymous) return false;
  if (b.replyTo) return false;
  if (!a.authorId || a.authorId !== b.authorId) return false;
  if (dayKey(a.createdAt) !== dayKey(b.createdAt)) return false;
  return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() <= GROUP_WINDOW_MS;
}

/**
 * Port of src/lib/chat-grouping.ts. Input oldest → newest; output newest → oldest
 * (for an inverted FlatList), with a day divider above each new calendar day.
 */
export function buildTimelineRows(messages: TimelineMessage[], t: TFunction = getT()): TimelineRow[] {
  const rows: TimelineRow[] = [];
  messages.forEach((m, i) => {
    const prev = messages[i - 1];
    const next = messages[i + 1];
    const newDay = !prev || dayKey(prev.createdAt) !== dayKey(m.createdAt);
    if (newDay) rows.push({ kind: "day", key: `day-${dayKey(m.createdAt)}-${m.id}`, label: dayLabel(m.createdAt, undefined, t) });
    rows.push({ kind: "msg", key: m.id, m, first: newDay || !prev || !sameTurn(prev, m), last: !next || !sameTurn(m, next) });
  });
  return rows.reverse();
}

/** "12 members" / "1 member". */
export const memberCount = (t: TFunction, n: number) => t.plural("mobile.chat.memberCount", n, { one: "{count} member", other: "{count} members" });
