import { useCallback } from "react";
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useOptimisticToggle } from "@/features/content";
import type { PlacesMoney as PM } from "@/types/api-types";
import { heroesApi, HEROES_PAGE } from "./api";

export const heroesKeys = {
  all: ["heroes"] as const,
  categories: (countryId: string) => ["heroes", "categories", countryId] as const,
  lists: ["heroes", "list"] as const,
  list: (category: string, q: string, countryId: string) => ["heroes", "list", category, q, countryId] as const,
  highlights: (countryId: string) => ["heroes", "highlights", countryId] as const,
  detail: (slug: string) => ["heroes", "detail", slug] as const,
};

export const useHeroCategories = (countryId = "") =>
  useQuery({ queryKey: heroesKeys.categories(countryId), queryFn: async () => (await heroesApi.categories({ countryId: countryId || undefined })).categories, staleTime: 10 * 60_000 });

export function useHeroes(f: { category: string; q: string; countryId: string }) {
  const query = useInfiniteQuery({
    queryKey: heroesKeys.list(f.category, f.q, f.countryId),
    queryFn: ({ pageParam, signal }) => heroesApi.list({ category: f.category || undefined, q: f.q || undefined, countryId: f.countryId || undefined, page: pageParam }, signal),
    initialPageParam: 1,
    getNextPageParam: (last, all) => (last.heroes.length < HEROES_PAGE ? undefined : all.length + 1),
    placeholderData: keepPreviousData,
  });
  return { ...query, heroes: query.data?.pages.flatMap((p) => p.heroes) ?? [] };
}

export const useHeroHighlights = (countryId = "") =>
  useQuery({ queryKey: heroesKeys.highlights(countryId), queryFn: async () => (await heroesApi.highlights({ countryId: countryId || undefined, take: 8 })).heroes, staleTime: 5 * 60_000 });

export const useHero = (slug: string) => useQuery({ queryKey: heroesKeys.detail(slug), queryFn: async () => (await heroesApi.detail(slug)).hero, enabled: !!slug });

/** Optimistic heart (blocks double taps; reverts + toasts "This hero isn't available." on 400). */
export function useHeroHeart(hero: Pick<PM.TownHero, "id" | "hearted" | "heartCount">) {
  const qc = useQueryClient();
  const send = useCallback(async () => {
    const r = await heroesApi.heart(hero.id);
    return { on: r.hearted, count: Math.max(0, r.heartCount) };
  }, [hero.id]);
  const settled = useCallback(() => void qc.invalidateQueries({ queryKey: heroesKeys.all }), [qc]);
  return useOptimisticToggle({ on: hero.hearted, count: hero.heartCount }, send, settled);
}
