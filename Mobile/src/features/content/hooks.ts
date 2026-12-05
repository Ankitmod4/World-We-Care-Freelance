import { useCallback, useEffect, useRef, useState } from "react";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { errorMessage } from "@/lib/api";
import { toast } from "@/ui";
import type { Content as C } from "@/types/api-types";
import { articlesApi, campaignsApi, CAMPAIGNS_PAGE, eventsApi, libraryApi, petitionsApi, PETITIONS_PAGE, sharedCategoriesApi } from "./api";

/** Query keys for the content module. Prefix ["content", area] so a whole area can be invalidated. */
export const contentKeys = {
  all: ["content"] as const,
  articles: {
    all: ["content", "articles"] as const,
    list: (category: string, q: string) => ["content", "articles", "list", category, q] as const,
    detail: (slug: string) => ["content", "articles", "detail", slug] as const,
    comments: (id: string) => ["content", "articles", "comments", id] as const,
  },
  library: {
    all: ["content", "library"] as const,
    themes: ["content", "library", "themes"] as const,
    theme: (slug: string) => ["content", "library", "theme", slug] as const,
    clips: (themeId: string) => ["content", "library", "clips", themeId] as const,
    following: ["content", "library", "following"] as const,
    clip: (id: string, theme: string) => ["content", "library", "clip", id, theme] as const,
    comments: (id: string) => ["content", "library", "comments", id] as const,
  },
  events: {
    all: ["content", "events"] as const,
    categories: (countryId = "") => ["content", "events", "categories", countryId] as const,
    list: (category: string, q: string, past: string, country: string) => ["content", "events", "list", category, q, past, country] as const,
    detail: (slug: string) => ["content", "events", "detail", slug] as const,
    mine: ["content", "events", "mine"] as const,
  },
  petitions: {
    all: ["content", "petitions"] as const,
    categories: (countryId = "") => ["content", "petitions", "categories", countryId] as const,
    list: (category: string, open: string, country: string) => ["content", "petitions", "list", category, open, country] as const,
    detail: (slug: string) => ["content", "petitions", "detail", slug] as const,
    mine: ["content", "petitions", "mine"] as const,
  },
  campaigns: {
    all: ["content", "campaigns"] as const,
    categories: (countryId = "") => ["content", "campaigns", "categories", countryId] as const,
    list: (category: string, live: string, country: string) => ["content", "campaigns", "list", category, live, country] as const,
    detail: (slug: string) => ["content", "campaigns", "detail", slug] as const,
    mine: ["content", "campaigns", "mine"] as const,
  },
  gratitudeCategories: ["content", "gratitude-categories"] as const,
};

const HOUR = 60 * 60 * 1000;

/* ── articles ─────────────────────────────────────────────── */

export function useArticles(category: string, q: string) {
  const query = useInfiniteQuery({
    queryKey: contentKeys.articles.list(category, q),
    queryFn: ({ pageParam, signal }) => articlesApi.list({ category: category || undefined, q: q || undefined, page: pageParam }, signal),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.pageCount ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
  });
  const first = query.data?.pages[0];
  return { ...query, articles: query.data?.pages.flatMap((p) => p.articles) ?? [], categories: first?.categories ?? [], total: first?.total ?? 0 };
}

export const useArticleCategoryTiles = () => useQuery({ queryKey: ["content", "articles", "tiles"] as const, queryFn: async () => (await articlesApi.categoryTiles()).categories, staleTime: HOUR });

export const useArticle = (slug: string) => useQuery({ queryKey: contentKeys.articles.detail(slug), queryFn: () => articlesApi.detail(slug), enabled: !!slug, staleTime: 5 * 60_000, refetchOnWindowFocus: false }); // each fetch counts a view

/* ── library ──────────────────────────────────────────────── */

export const useLibraryThemes = () => useQuery({ queryKey: contentKeys.library.themes, queryFn: async () => (await libraryApi.themes()).themes });
export const useLibraryTheme = (slug: string) => useQuery({ queryKey: contentKeys.library.theme(slug), queryFn: async () => (await libraryApi.theme(slug)).theme, enabled: !!slug });

function clipPages(key: readonly unknown[], fetcher: (page: number, signal?: AbortSignal) => Promise<C.LibraryClipsResponse>, enabled = true) {
  return { queryKey: key, queryFn: ({ pageParam, signal }: { pageParam: number; signal?: AbortSignal }) => fetcher(pageParam, signal), initialPageParam: 1, getNextPageParam: (last: C.LibraryClipsResponse) => (last.page < last.pageCount ? last.page + 1 : undefined), enabled };
}

export function useThemeClips(themeId: string | undefined) {
  const q = useInfiniteQuery(clipPages(contentKeys.library.clips(themeId ?? ""), (p, s) => libraryApi.clips(themeId ?? "", p, s), !!themeId));
  return { ...q, clips: q.data?.pages.flatMap((p) => p.clips) ?? [], total: q.data?.pages[0]?.total ?? 0 };
}

export function useFollowingClips(enabled: boolean) {
  const q = useInfiniteQuery(clipPages(contentKeys.library.following, libraryApi.following, enabled));
  return { ...q, clips: q.data?.pages.flatMap((p) => p.clips) ?? [] };
}

export const useClipPage = (clipId: string, themeSlug: string) =>
  useQuery({ queryKey: contentKeys.library.clip(clipId, themeSlug), queryFn: () => libraryApi.clipPage(clipId, themeSlug), enabled: !!clipId && !!themeSlug, staleTime: 5 * 60_000, refetchOnWindowFocus: false }); // each fetch counts a view

/* ── events ───────────────────────────────────────────────── */

/** Counts narrow to `countryId` when given (the calendar); the submit form passes nothing. */
export const useEventCategories = (countryId = "") => useQuery({ queryKey: contentKeys.events.categories(countryId), queryFn: async () => (await eventsApi.categories(countryId || undefined)).categories, staleTime: HOUR });

export function useEvents(f: { category: string; q: string; past: boolean; countryId: string }) {
  const query = useInfiniteQuery({
    queryKey: contentKeys.events.list(f.category, f.q, f.past ? "past" : "upcoming", f.countryId),
    queryFn: ({ pageParam, signal }) => eventsApi.list({ category: f.category || undefined, q: f.q || undefined, past: f.past ? "1" : undefined, countryId: f.countryId || undefined, page: pageParam }, signal),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.pageCount ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
  });
  return { ...query, events: query.data?.pages.flatMap((p) => p.events) ?? [], total: query.data?.pages[0]?.total ?? 0 };
}

export const useEvent = (slug: string) => useQuery({ queryKey: contentKeys.events.detail(slug), queryFn: () => eventsApi.detail(slug), enabled: !!slug });
export const useMyEvents = () => useQuery({ queryKey: contentKeys.events.mine, queryFn: eventsApi.mine });

/* ── petitions ────────────────────────────────────────────── */

export const usePetitionCategories = (countryId = "") => useQuery({ queryKey: contentKeys.petitions.categories(countryId), queryFn: async () => (await petitionsApi.categories(countryId || undefined)).categories, staleTime: HOUR });

export function usePetitions(f: { category: string; open: boolean; countryId: string }) {
  const query = useInfiniteQuery({
    queryKey: contentKeys.petitions.list(f.category, f.open ? "open" : "all", f.countryId),
    queryFn: ({ pageParam, signal }) => petitionsApi.list({ category: f.category || undefined, open: f.open ? "1" : undefined, country: f.countryId || undefined, page: pageParam }, signal),
    initialPageParam: 1,
    // No total in the response: a short page is the last one.
    getNextPageParam: (last, all) => (last.petitions.length < PETITIONS_PAGE ? undefined : all.length + 1),
    placeholderData: keepPreviousData,
  });
  return { ...query, petitions: query.data?.pages.flatMap((p) => p.petitions) ?? [] };
}

export const usePetition = (slug: string) => useQuery({ queryKey: contentKeys.petitions.detail(slug), queryFn: () => petitionsApi.detail(slug), enabled: !!slug });
export const useMyPetitions = () => useQuery({ queryKey: contentKeys.petitions.mine, queryFn: async () => (await petitionsApi.mine()).petitions });

/* ── campaigns ────────────────────────────────────────────── */

export const useCampaignCategories = (countryId = "") => useQuery({ queryKey: contentKeys.campaigns.categories(countryId), queryFn: async () => (await campaignsApi.categories(countryId || undefined)).categories, staleTime: HOUR });

export function useCampaigns(f: { category: string; live: boolean; countryId: string }) {
  const query = useInfiniteQuery({
    queryKey: contentKeys.campaigns.list(f.category, f.live ? "live" : "all", f.countryId),
    queryFn: ({ pageParam, signal }) => campaignsApi.list({ category: f.category || undefined, live: f.live ? "1" : undefined, countryId: f.countryId || undefined, page: pageParam }, signal),
    initialPageParam: 1,
    getNextPageParam: (last, all) => (last.campaigns.length < CAMPAIGNS_PAGE ? undefined : all.length + 1),
    placeholderData: keepPreviousData,
  });
  return { ...query, campaigns: query.data?.pages.flatMap((p) => p.campaigns) ?? [] };
}

export const useCampaign = (slug: string) => useQuery({ queryKey: contentKeys.campaigns.detail(slug), queryFn: () => campaignsApi.detail(slug), enabled: !!slug });
export const useMyCampaigns = () => useQuery({ queryKey: contentKeys.campaigns.mine, queryFn: campaignsApi.mine });

export const useGratitudeCategories = () => useQuery({ queryKey: contentKeys.gratitudeCategories, queryFn: async () => (await sharedCategoriesApi.gratitude()).categories, staleTime: HOUR });

/* ── optimistic toggles ───────────────────────────────────── */

export interface ToggleState {
  on: boolean;
  count: number;
}

/**
 * Optimistic on/off with a counter (like, save, follow, RSVP, support).
 * Flips instantly, then takes the server's numbers; on failure it reverts
 * and toasts the server's message. Re-seeds when the server data changes.
 */
/** `send` gets the state the member asked for, for endpoints that take it (a repeat then changes nothing). */
export function useOptimisticToggle(server: ToggleState, send: (want: boolean) => Promise<ToggleState>, onSettled?: () => void) {
  const [state, setState] = useState(server);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  useEffect(() => setState(server), [server.on, server.count]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    const before = state;
    setState({ on: !before.on, count: Math.max(0, before.count + (before.on ? -1 : 1)) });
    try {
      setState(await send(!before.on));
      onSettled?.();
    } catch (err) {
      setState(before);
      toast(errorMessage(err), "error");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }, [state, send, onSettled]);

  return { ...state, pending, toggle };
}

export interface ReactionState {
  reaction: C.ContentReactionType | null;
  count: number;
}

/**
 * Optimistic reaction. Sending the current type removes it (server rule:
 * same type toggles off, a different type switches without changing the count).
 */
export function useOptimisticReaction(server: ReactionState, send: (type: C.ContentReactionType) => Promise<ReactionState>, onSettled?: () => void) {
  const [state, setState] = useState(server);
  const busy = useRef(false);
  useEffect(() => setState(server), [server.reaction, server.count]); // eslint-disable-line react-hooks/exhaustive-deps

  const react = useCallback(
    async (type: C.ContentReactionType) => {
      if (busy.current) return;
      busy.current = true;
      const before = state;
      const removing = before.reaction === type;
      setState({ reaction: removing ? null : type, count: Math.max(0, before.count + (removing ? -1 : before.reaction ? 0 : 1)) });
      try {
        setState(await send(type));
        onSettled?.();
      } catch (err) {
        setState(before);
        toast(errorMessage(err), "error");
      } finally {
        busy.current = false;
      }
    },
    [state, send, onSettled],
  );

  return { ...state, react };
}
