/**
 * Site-wide search. Contract: worldwecare.com/docs/features/account.md (Search → Site-wide search).
 * GET /api/user/search?q&countryId. q < 2 chars returns nothing; at most 6 hits per kind.
 * Posts are matched on their text only (never an anonymous post by its author's name).
 */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, queryKeys } from "@/lib/api";
import { msg, type Msg } from "@/lib/i18n";
import type { AreaName } from "@/theme";
import type { Account } from "@/types/api-types";

export const searchApi = {
  search: (q: string, countryId: string | undefined, signal?: AbortSignal) =>
    api.get<Account.AccountSearchResponse>("/api/user/search", { q, countryId }, signal),
};

/** One entry per kind, in the order results are shown: label, icon, colour area and its list screen. Translate the label with `t.msg`. */
export const SEARCH_KINDS: readonly { kind: Account.AccountSearchKind; label: Msg; emoji: string; area: AreaName; browse: string }[] = [
  { kind: "member", label: msg("mobile.search.kindMembers2", "Members"), emoji: "🙂", area: "social", browse: "/members" },
  { kind: "post", label: msg("mobile.search.kindPosts", "Posts"), emoji: "📝", area: "feed", browse: "/" },
  { kind: "room", label: msg("mobile.search.kindRooms", "Chat rooms"), emoji: "💬", area: "chat", browse: "/chatrooms" },
  { kind: "place", label: msg("mobile.search.kindPlaces", "Places"), emoji: "📍", area: "places", browse: "/places" },
  { kind: "event", label: msg("mobile.search.kindEvents", "Events"), emoji: "📅", area: "events", browse: "/events" },
  { kind: "live", label: msg("mobile.search.kindLive", "Live"), emoji: "📡", area: "live", browse: "/live" },
  { kind: "campaign", label: msg("mobile.search.kindCampaigns", "Campaigns"), emoji: "📣", area: "campaigns", browse: "/campaigns" },
  { kind: "petition", label: msg("mobile.search.kindPetitions", "Petitions"), emoji: "✍️", area: "petitions", browse: "/petitions" },
  { kind: "hero", label: msg("mobile.search.kindHeroes", "Town heroes"), emoji: "🏅", area: "heroes", browse: "/town-heroes" },
  { kind: "article", label: msg("mobile.search.kindArticles", "Articles"), emoji: "📄", area: "articles", browse: "/articles" },
];

/** `value`, updated only after it has stopped changing for `ms` (search-as-you-type). */
export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function useSearch(rawQuery: string, countryId?: string) {
  const q = useDebounced(rawQuery.trim().slice(0, 120), 300);
  const enabled = q.length >= 2;
  const query = useQuery({
    queryKey: queryKeys.search(q, countryId ?? ""),
    queryFn: ({ signal }) => searchApi.search(q, countryId, signal),
    enabled,
    placeholderData: (prev) => prev,
    staleTime: 60_000,
  });
  return { ...query, q, enabled };
}
