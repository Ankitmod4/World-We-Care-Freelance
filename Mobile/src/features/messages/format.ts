import { Platform, Share } from "react-native";

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Stable per-day key for grouping bubbles. */
export function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** "Today", "Yesterday", "Monday", then "12 Nov" / "12 Nov 2025". */
export function dayLabel(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const diff = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
  if (diff <= 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff < 7) return d.toLocaleDateString(undefined, { weekday: "long" });
  return d.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" as const } : {}),
  });
}

/** "9:41 AM" in the device locale. */
export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

interface WebClipboard {
  writeText(text: string): Promise<void>;
}

/**
 * Copy on the web (navigator.clipboard). The app has no clipboard module on
 * native (no new dependencies), so native opens the share sheet, which offers "Copy".
 */
export async function copyText(text: string): Promise<"copied" | "shared" | "failed"> {
  if (Platform.OS === "web") {
    const clip = (globalThis as { navigator?: { clipboard?: WebClipboard } }).navigator?.clipboard;
    if (!clip) return "failed";
    try {
      await clip.writeText(text);
      return "copied";
    } catch {
      return "failed";
    }
  }
  try {
    await Share.share({ message: text });
    return "shared";
  } catch {
    return "failed";
  }
}

export const copyLabel = Platform.OS === "web" ? "Copy text" : "Copy or share text";
