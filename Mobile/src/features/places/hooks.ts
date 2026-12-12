import { useCallback, useEffect, useMemo, useState } from "react";
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { toast } from "@/ui";
import { useOptimisticToggle } from "@/features/content";
import { useArea } from "@/theme";
import { PLACE_TYPES, safeHex } from "./format";
import type { PlacesMoney as PM } from "@/types/api-types";
import { geoApi, PLACES_PAGE, placesApi } from "./api";

/** Query keys: prefix ["places"] so the whole directory can be invalidated. */
export const placesKeys = {
  all: ["places"] as const,
  types: (countryId: string) => ["places", "types", countryId] as const,
  lists: ["places", "list"] as const,
  list: (f: PlacesFilters) => ["places", "list", f] as const,
  detail: (slug: string) => ["places", "detail", slug] as const,
  filterSets: ["places", "filter-sets"] as const,
  states: (countryId: string) => ["geo", "states", countryId] as const,
};

const HOUR = 60 * 60_000;

/** Debounced copy of a value (the web refetches 250 ms after typing stops). */
export function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export const useStates = (countryId: string) =>
  useQuery({ queryKey: placesKeys.states(countryId), queryFn: async () => (await geoApi.states(countryId)).items, enabled: !!countryId, staleTime: HOUR });

export const usePlaceTypes = (countryId: string) =>
  useQuery({ queryKey: placesKeys.types(countryId), queryFn: async () => (await placesApi.types({ countryId: countryId || undefined })).types, staleTime: 5 * 60_000 });

export interface PlacesFilters {
  types: PM.PlaceType[];
  donorOnly: boolean;
  countryId: string;
  stateId: string;
  q: string;
  saved: boolean;
  /** "Near me": centre + radius. The server boxes the search and fills distanceKm. */
  near?: { lat: number; lng: number; km: number } | null;
  /** Map view: only places with coordinates. */
  mappable?: boolean;
}

/** Radius choices for "Near me" (km). */
export const NEAR_RADII = [5, 10, 25, 50] as const;
export type NearRadius = (typeof NEAR_RADII)[number];

/**
 * Paged directory list. Keeps the previous page on screen while a new filter loads.
 *
 * Near me / map: pages are 200 (the max), because the server only sorts by
 * distance inside one page. Near me then sorts every loaded page by distance
 * and drops the corners of the server's square box, so "within 10 km" is true.
 */
export function usePlaces(f: PlacesFilters, enabled = true) {
  const near = f.near ?? null;
  const big = !!near || !!f.mappable;
  const query = useInfiniteQuery({
    queryKey: placesKeys.list(f),
    queryFn: ({ pageParam, signal }) =>
      placesApi.list(
        {
          types: f.types.length ? f.types.join(",") : undefined,
          donorOnly: f.donorOnly ? "1" : undefined,
          countryId: f.countryId || undefined,
          stateId: f.stateId || undefined,
          saved: f.saved ? "1" : undefined,
          q: f.q || undefined,
          lat: near?.lat,
          lng: near?.lng,
          km: near?.km,
          mappable: f.mappable ? "1" : undefined,
          perPage: big ? 200 : PLACES_PAGE,
          page: pageParam,
        },
        signal,
      ),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.pageCount ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
    enabled,
  });
  const places = useMemo(() => {
    const all = query.data?.pages.flatMap((p) => p.places) ?? [];
    if (!near) return all;
    return all
      .filter((p) => p.distanceKm === null || p.distanceKm <= near.km)
      .sort((x, y) => (x.distanceKm ?? Number.POSITIVE_INFINITY) - (y.distanceKm ?? Number.POSITIVE_INFINITY));
  }, [query.data, near]);
  return { ...query, places, total: query.data?.pages[0]?.total ?? 0 };
}

/** One place. Each fetch counts a view, so don't refetch on focus. */
export const usePlace = (slug: string) =>
  useQuery({ queryKey: placesKeys.detail(slug), queryFn: async () => (await placesApi.detail(slug)).place, enabled: !!slug, staleTime: 5 * 60_000, refetchOnWindowFocus: false });

/** Optimistic save toggle (the endpoint is a toggle: the hook blocks double taps). */
export function usePlaceSave(place: { id: string; slug: string; saved: boolean; saveCount: number }) {
  const qc = useQueryClient();
  const send = useCallback(async () => {
    const r = await placesApi.save(place.id);
    // Patch the detail in place: refetching it would count another view.
    qc.setQueryData<PM.PlaceDetail>(placesKeys.detail(place.slug), (old) => (old ? { ...old, saved: r.saved, saveCount: r.saveCount } : old));
    return { on: r.saved, count: r.saveCount };
  }, [place.id, place.slug, qc]);
  const settled = useCallback(() => void qc.invalidateQueries({ queryKey: placesKeys.lists }), [qc]);
  return useOptimisticToggle({ on: place.saved, count: place.saveCount }, send, settled);
}

/* ── saved filter sets ─────────────────────────────────────── */

export const FILTER_SETS_MAX = 20;

export const usePlaceFilterSets = () => useQuery({ queryKey: placesKeys.filterSets, queryFn: async () => (await placesApi.filterSets()).sets });

/** Mirrors cleanFilters: only types, donorOnly (true), stateId (≤40) and q (≤120) are stored. */
export function toFilterSet(f: Pick<PlacesFilters, "types" | "donorOnly" | "stateId" | "q">): PM.PlaceFilterSetFilters {
  const out: PM.PlaceFilterSetFilters = {};
  if (f.types.length) out.types = f.types;
  if (f.donorOnly) out.donorOnly = true;
  if (f.stateId && f.stateId.length <= 40) out.stateId = f.stateId;
  const q = f.q.trim().slice(0, 120);
  if (q) out.q = q;
  return out;
}

export function useSaveFilterSet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: PM.SavePlaceFilterSetRequest) => placesApi.saveFilterSet(b),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: placesKeys.filterSets });
      toast(getT()("mobile.places.filterSetSaved", "Saved “{name}”", { name: r.set.name }), "success");
    },
    onError: (err) => toast(errorMessage(err), "error"),
  });
}

export function useDeleteFilterSet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => placesApi.deleteFilterSet(id),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: placesKeys.filterSets });
      const before = qc.getQueryData<PM.PlaceFilterSet[]>(placesKeys.filterSets);
      qc.setQueryData<PM.PlaceFilterSet[]>(placesKeys.filterSets, (old) => old?.filter((s) => s.id !== id));
      return { before };
    },
    onError: (err, _id, ctx) => {
      if (ctx?.before) qc.setQueryData(placesKeys.filterSets, ctx.before);
      toast(errorMessage(err), "error");
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: placesKeys.filterSets }),
  });
}

/* ── type tiles + colours ──────────────────────────────────── */

export interface PlaceTypeInfo {
  value: PM.PlaceType;
  label: string;
  emoji: string;
  /** "#RRGGBB" from the API's pin colour (the built-in PLACE_TYPES colour until loaded). */
  color: string;
  blurb?: string;
  /** null until the counts have loaded. */
  count: number | null;
}

/**
 * The 10 tiles in fixed order, with live counts/colours when loaded and the
 * built-in labels/emoji before that, plus a lookup for cards.
 */
export function usePlaceTypeInfo(countryId: string) {
  const a = useArea("places");
  const tr = useT();
  const tiles = usePlaceTypes(countryId);
  // Labels/blurbs: the server sends the same fixed English as PLACE_TYPES, so
  // the app's translation is used (English unchanged).
  const list = useMemo<PlaceTypeInfo[]>(() => {
    const live = tiles.data ?? [];
    return PLACE_TYPES.map((t) => {
      const l = live.find((x) => x.value === t.value);
      return { value: t.value, label: tr.msg(t.label), emoji: l?.emoji ?? t.emoji, color: safeHex(l?.colour, t.colour), blurb: l?.blurb ? tr.msg(t.blurb) : undefined, count: l ? l.count : null };
    });
  }, [tiles.data, a.color, tr]);
  const metaFor = useCallback(
    (type: PM.PlaceType) => list.find((t) => t.value === type) ?? { value: type, label: tr("mobile.places.placeFallback", "Place"), emoji: a.emoji, color: a.color, count: null },
    [list, a.color, a.emoji, tr],
  );
  return { tiles: list, metaFor, query: tiles };
}
