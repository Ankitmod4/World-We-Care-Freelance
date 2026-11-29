import { statusColors, useArea, useTheme } from "@/theme";
import type { MessagingLive as M } from "@/types/api-types";
import { GROUP_WINDOW_MS } from "./api";
import type { TimelineMessage } from "./hooks";

export const ANON_NAME = "Anonymous member";

export interface TierStyle {
  label: string;
  emoji: string;
  /** Readable #RRGGBB tint for pills and accents. */
  color: string;
  /** Support & crisis rooms get the quieter look. */
  calm: boolean;
}

/** Tier → label, emoji and colour (tokens only). */
export function useTierStyles(): Record<M.ChatTier, TierStyle> {
  const a = useArea("chat");
  const { colors } = useTheme();
  return {
    PUBLIC: { label: "Open room", emoji: "💬", color: a.text, calm: false },
    SUPPORT: { label: "Support", emoji: "🌿", color: colors.brand, calm: true },
    CRISIS: { label: "Crisis support", emoji: "🫶", color: statusColors.danger, calm: true },
    CAVALRY: { label: "Cavalry", emoji: "🛡️", color: statusColors.gold, calm: false },
  };
}

export const isCalmTier = (t: M.ChatTier) => t === "SUPPORT" || t === "CRISIS";

const HEX = /^#[0-9a-fA-F]{6}$/;
/** The room's own colour when it's a usable #RRGGBB, else the fallback. */
export const roomColor = (c: string | null | undefined, fallback: string) => (c && HEX.test(c) ? c : fallback);

export const roomTitle = (r: { name: string; emoji: string | null }) => `${r.name} ${r.emoji ?? "💬"}`;

/** Anonymous messages never reveal the author, even though the API still sends it (spec privacy note). */
export const displayName = (m: Pick<M.ChatMessage, "isAnonymous" | "authorName">) => (m.isAnonymous ? ANON_NAME : m.authorName);

const dayKey = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

export function dayLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (dayKey(iso) === dayKey(now.toISOString())) return "Today";
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (dayKey(iso) === dayKey(y.toISOString())) return "Yesterday";
  return d.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" as const } : {}),
  });
}

export const clockTime = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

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
export function buildTimelineRows(messages: TimelineMessage[]): TimelineRow[] {
  const rows: TimelineRow[] = [];
  messages.forEach((m, i) => {
    const prev = messages[i - 1];
    const next = messages[i + 1];
    const newDay = !prev || dayKey(prev.createdAt) !== dayKey(m.createdAt);
    if (newDay) rows.push({ kind: "day", key: `day-${dayKey(m.createdAt)}-${m.id}`, label: dayLabel(m.createdAt) });
    rows.push({ kind: "msg", key: m.id, m, first: newDay || !prev || !sameTurn(prev, m), last: !next || !sameTurn(m, next) });
  });
  return rows.reverse();
}

/** "12 members" / "1 member". */
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
