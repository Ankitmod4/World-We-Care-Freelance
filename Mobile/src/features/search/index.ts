/**
 * Site-wide search. Contract: worldwecare.com/docs/features/account.md (Search → Site-wide search).
 * GET /api/user/search?q&countryId. q < 2 chars returns nothing; at most 6 hits per kind.
 */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, queryKeys } from "@/lib/api";
import { msg, type Msg } from "@/lib/i18n";
import type { Account } from "@/types/api-types";

export const searchApi = {
  search: (q: string, countryId: string | undefined, signal?: AbortSignal) =>
    api.get<Account.AccountSearchResponse>("/api/user/search", { q, countryId }, signal),
};

/** Section label + default emoji per kind (account.md → Search). Translate the label with `t.msg`. */
export const SEARCH_KINDS: readonly { kind: Account.AccountSearchKind; label: Msg; emoji: string }[] = [
  { kind: "member", label: msg("mobile.search.kindMembers", "Members"), emoji: "🙂" },
  { kind: "room", label: msg("mobile.search.kindRooms", "Chatrooms"), emoji: "💬" },
  { kind: "article", label: msg("mobile.search.kindArticles", "Articles"), emoji: "📄" },
  { kind: "event", label: msg("mobile.search.kindEvents", "Events"), emoji: "📅" },
  { kind: "campaign", label: msg("mobile.search.kindCampaigns", "Campaigns"), emoji: "📣" },
  { kind: "place", label: msg("mobile.search.kindPlaces", "Places"), emoji: "📍" },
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
