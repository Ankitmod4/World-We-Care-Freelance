import { useCallback, useEffect, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { create } from "zustand";
import { errorMessage, queryKeys } from "@/lib/api";
import { getT } from "@/lib/i18n";
import { getItem, setItem } from "@/lib/utils/storage";
import { toast } from "@/ui";
import type { Feed as F } from "@/types/api-types";
import { feedApi, gratitudeApi, utilsApi } from "../api/feed-api";

const HOUR = 60 * 60 * 1000;

export const feedKeys = {
  post: (id: string) => ["feed", "post", id] as const,
  gratitude: {
    all: ["gratitude"] as const,
    list: (category: string) => ["gratitude", "list", category] as const,
    entry: (id: string) => ["gratitude", "entry", id] as const,
    comments: (id: string) => ["gratitude", "comments", id] as const,
    categories: ["gratitude", "categories"] as const,
    tiles: ["gratitude", "tiles"] as const,
  },
  locales: ["locales"] as const,
};

/** Infinite feed. `posts` is the flattened list; call `fetchNextPage` near the end. */
export function useFeed(countryId?: string) {
  const query = useInfiniteQuery({
    queryKey: queryKeys.feed.list(countryId),
    queryFn: ({ pageParam, signal }) => feedApi.list({ cursor: pageParam, countryId }, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const posts = query.data?.pages.flatMap((p) => p.items) ?? [];
  return { ...query, posts };
}

export const usePost = (id: string) => useQuery({ queryKey: feedKeys.post(id), queryFn: async () => (await feedApi.detail(id)).post, enabled: !!id });

/** Post comments, newest first (server order), cursor pages. */
export function usePostComments(postId: string) {
  const q = useInfiniteQuery({
    queryKey: queryKeys.feed.comments(postId),
    queryFn: ({ pageParam, signal }) => feedApi.comments(postId, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: !!postId,
  });
  return { ...q, comments: q.data?.pages.flatMap((p) => p.items) ?? [] };
}

/* ── gratitude ─────────────────────────────────────────────── */

export function useGratitude(category: string) {
  const q = useInfiniteQuery({
    queryKey: feedKeys.gratitude.list(category),
    queryFn: ({ pageParam, signal }) => gratitudeApi.list({ cursor: pageParam, category: category || undefined }, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  return { ...q, items: q.data?.pages.flatMap((p) => p.items) ?? [] };
}

export const useGratitudeEntry = (id: string) => useQuery({ queryKey: feedKeys.gratitude.entry(id), queryFn: async () => (await gratitudeApi.detail(id)).entry, enabled: !!id });
export const useGratitudeComments = (id: string) => useQuery({ queryKey: feedKeys.gratitude.comments(id), queryFn: async () => (await gratitudeApi.comments(id)).comments, enabled: !!id });
export const useGratitudeCategories = () => useQuery({ queryKey: feedKeys.gratitude.categories, queryFn: async () => (await gratitudeApi.categories()).categories, staleTime: HOUR });
export const useGratitudeTiles = () => useQuery({ queryKey: feedKeys.gratitude.tiles, queryFn: async () => (await gratitudeApi.categoryTiles()).categories, staleTime: 5 * 60_000 });

/* ── translation ───────────────────────────────────────────── */

const LOCALE_KEY = "translateLocale";

interface TranslateState {
  /** The language posts are translated into (an enabled locale code). null = not chosen yet. */
  locale: string | null;
  setLocale: (code: string) => void;
}

export const useTranslateLocale = create<TranslateState>((set) => ({
  locale: null,
  setLocale: (locale) => {
    set({ locale });
    void setItem(LOCALE_KEY, locale);
  },
}));
void getItem(LOCALE_KEY).then((v) => {
  if (v) useTranslateLocale.setState({ locale: v });
});

export const useLocales = () => useQuery({ queryKey: feedKeys.locales, queryFn: async () => (await utilsApi.locales()).locales, staleTime: HOUR });

/** The device language if it's enabled on the server, otherwise the first non-English one. */
export function defaultTranslateLocale(locales: F.FeedLocale[]): string | null {
  const device = (Intl.DateTimeFormat().resolvedOptions().locale || "en").split("-")[0] ?? "en";
  const others = locales.filter((l) => l.code !== "en");
  return others.find((l) => l.code === device)?.code ?? others[0]?.code ?? null;
}

/**
 * "Translate" for one piece of content (post / comment / gratitude body).
 * Toggles between the original and the translation; caches the result.
 */
export function useTranslation(ref: F.FeedContentRef) {
  const locales = useLocales();
  const chosen = useTranslateLocale((s) => s.locale);
  const [text, setText] = useState<string | null>(null);
  const [showing, setShowing] = useState(false);
  const [pending, setPending] = useState(false);
  const target = chosen ?? defaultTranslateLocale(locales.data ?? []);
  const available = !!target && (locales.data?.length ?? 0) > 1;

  const toggle = useCallback(async () => {
    if (showing) return setShowing(false);
    if (text) return setShowing(true);
    if (!target) return;
    setPending(true);
    try {
      const r = await utilsApi.translate([ref], target);
      const value = r.values[`${ref.kind}:${ref.id}:${ref.field}`] ?? Object.values(r.values)[0];
      if (!value) {
        const t = getT();
        toast(t("mobile.feed.noTranslation", "No translation available for this yet."), "info");
      } else {
        setText(value);
        setShowing(true);
      }
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setPending(false);
    }
  }, [showing, text, target, ref]);

  const localeName = locales.data?.find((l) => l.code === target)?.name ?? target ?? "";
  return { available, showing, text: showing ? text : null, pending, toggle, localeName };
}

/** The language "Translate" goes to, and whether there's any to go to. */
export function useTranslateTarget() {
  const locales = useLocales();
  const chosen = useTranslateLocale((s) => s.locale);
  const target = chosen ?? defaultTranslateLocale(locales.data ?? []);
  const available = !!target && (locales.data?.length ?? 0) > 1;
  const localeName = locales.data?.find((l) => l.code === target)?.name ?? target ?? "";
  return { target, available, localeName };
}

/**
 * "Translate" for a whole page (an event, campaign, petition, place, hero,
 * room…): every listed field in one request. `pick(field, original)` gives
 * the translation while it's showing, otherwise the original.
 */
export function useTranslatedFields(kind: F.FeedContentKind, id: string, fields: readonly string[]) {
  const locales = useLocales();
  const chosen = useTranslateLocale((s) => s.locale);
  const [values, setValues] = useState<Record<string, string> | null>(null);
  const [showing, setShowing] = useState(false);
  const [pending, setPending] = useState(false);
  const target = chosen ?? defaultTranslateLocale(locales.data ?? []);
  const available = !!target && (locales.data?.length ?? 0) > 1;
  const fieldKey = fields.join(",");

  // Another item (or language) means the old translation no longer applies.
  useEffect(() => {
    setValues(null);
    setShowing(false);
  }, [kind, id, fieldKey, target]);

  const toggle = useCallback(async () => {
    if (showing) return setShowing(false);
    if (values) return setShowing(true);
    if (!target) return;
    setPending(true);
    try {
      const r = await utilsApi.translate(
        fieldKey.split(",").map((field) => ({ kind, id, field })),
        target,
      );
      if (!Object.keys(r.values).length) {
        toast(getT()("mobile.feed.noTranslation", "No translation available for this yet."), "info");
      } else {
        setValues(r.values);
        setShowing(true);
      }
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setPending(false);
    }
  }, [showing, values, target, kind, id, fieldKey]);

  const pick = useCallback(
    <T extends string | null | undefined>(field: string, original: T): T | string => (showing && values?.[`${kind}:${id}:${field}`]) || original,
    [showing, values, kind, id],
  );
  const localeName = locales.data?.find((l) => l.code === target)?.name ?? target ?? "";
  return { available, showing, pending, toggle, pick, localeName };
}

export type TranslatedFields = ReturnType<typeof useTranslatedFields>;
