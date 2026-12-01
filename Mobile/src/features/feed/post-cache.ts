/**
 * Keeps every cached copy of a post in step after a reaction / save / delete,
 * so a card that scrolls off-screen (FlatList recycles it) comes back with the
 * new state. Covers the feed, profile lists, saved posts and the post detail.
 */
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { queryKeys } from "@/lib/api";

interface WithId {
  id: string;
}
interface Paged {
  pages: Array<{ items: unknown[] }>;
}

const LIST_ROOTS: QueryKey[] = [queryKeys.feed.all, ["profile"], ["saved"]];

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const hasId = (v: unknown, id: string): v is WithId => isRecord(v) && v.id === id;
const isPaged = (v: unknown): v is Paged =>
  isRecord(v) && Array.isArray(v.pages) && v.pages.every((p) => isRecord(p) && Array.isArray(p.items));

type Change = Record<string, unknown> | "remove";

function apply(data: unknown, id: string, change: Change): unknown {
  if (hasId(data, id)) return change === "remove" ? data : { ...data, ...change };
  if (!isPaged(data)) return data;
  let touched = false;
  const pages = data.pages.map((p) => {
    if (!p.items.some((it) => hasId(it, id))) return p;
    touched = true;
    const items = change === "remove" ? p.items.filter((it) => !hasId(it, id)) : p.items.map((it) => (hasId(it, id) && isRecord(it) ? { ...it, ...change } : it));
    return { ...p, items };
  });
  return touched ? { ...data, pages } : data;
}

/** Merge fields into every cached copy of post `id`. */
export function patchPost(qc: QueryClient, id: string, patch: Record<string, unknown>) {
  for (const root of LIST_ROOTS) qc.setQueriesData<unknown>({ queryKey: root }, (old: unknown) => apply(old, id, patch));
}

/** Drop post `id` from every cached list (after delete). */
export function removePostFromCache(qc: QueryClient, id: string) {
  for (const root of LIST_ROOTS) qc.setQueriesData<unknown>({ queryKey: root }, (old: unknown) => apply(old, id, "remove"));
}

/** The first http(s) link in a post body (trailing punctuation trimmed). */
export function firstUrl(body: string): string | null {
  const m = body.match(/https?:\/\/[^\s<>"'`]+/i);
  if (!m) return null;
  return m[0].replace(/[).,!?;:*~_\]]+$/, "");
}

/** `/uploads/x.webp` → `/uploads/x-thumb.webp` (raster uploads only; may not exist). */
export function thumbUrlFor(url: string): string | null {
  if (!url.includes("/uploads/")) return null;
  const m = url.match(/^(.*)\.([a-z0-9]+)(\?.*)?$/i);
  if (!m || !m[1] || !m[2]) return null;
  if (["svg", "gif", "ico", "avif"].includes(m[2].toLowerCase())) return null;
  if (m[1].endsWith("-thumb")) return null;
  return `${m[1]}-thumb.webp`;
}
