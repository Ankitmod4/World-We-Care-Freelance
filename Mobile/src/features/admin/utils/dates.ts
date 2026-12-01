import { getT } from "@/lib/i18n";

/** "2026-12-10T18:30:00.000Z" → "2026-12-10 23:30" in the device's local time (for editing). */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "YYYY-MM-DD HH:mm" (local) → ISO string, or null when it isn't a valid date. */
export function fromLocalInput(value: string): string | null {
  const m = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Readable date + time ("Thu, Dec 10 · 6:30 PM"). */
export function readableDateTime(iso: string | null | undefined, timeZone?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  const locale = getT().locale;
  try {
    const date = d.toLocaleDateString(locale, { weekday: "short", month: "short", day: "numeric", timeZone });
    const time = d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", timeZone });
    return `${date} · ${time}`;
  } catch {
    return d.toLocaleString();
  }
}

/** "2026-12-10T00:00:00.000Z" → "2026-12-10" (date-only fields are UTC midnights). */
export function isoDateOnly(iso: string): string {
  return iso.slice(0, 10);
}
