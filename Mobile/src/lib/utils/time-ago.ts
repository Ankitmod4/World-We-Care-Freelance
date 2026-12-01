import { getT } from "@/lib/i18n/current";

/** True while timeAgo() would say "just now" (under 45 s) — compare this, not the translated text. */
export function isJustNow(iso: string, now: Date = new Date()): boolean {
  return now.getTime() - new Date(iso).getTime() < 45_000;
}

/**
 * "just now", "5m", "3h", "2d", then a short date — in the app language.
 * Input is an ISO string. Uses the current translator, so it re-renders in
 * the new language whenever the screen does.
 */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const t = getT();
  const then = new Date(iso);
  const s = Math.max(0, Math.round((now.getTime() - then.getTime()) / 1000));
  if (s < 45) return t("mobile.time.justNow", "just now");
  const m = Math.round(s / 60);
  if (m < 60) return t("mobile.time.minutesShort", "{n}m", { n: m });
  const h = Math.round(m / 60);
  if (h < 24) return t("mobile.time.hoursShort", "{n}h", { n: h });
  const d = Math.round(h / 24);
  if (d < 7) return t("mobile.time.daysShort", "{n}d", { n: d });
  return t.date(then, {
    day: "numeric",
    month: "short",
    ...(then.getFullYear() !== now.getFullYear() ? { year: "numeric" as const } : {}),
  });
}
