/**
 * Town Heroes.
 * Contract: worldwecare.com/docs/features/places-money.md (Town Heroes) plus the
 * app endpoint GET /api/user/town-heroes/[slug] (PlacesMoney.TownHeroDetailResponse).
 */
import { api } from "@/lib/api";
import type { PlacesMoney as PM } from "@/types/api-types";

const e = encodeURIComponent;

/** Page size (default 30, max 60). No total in the response: a short page is the last. */
export const HEROES_PAGE = 30;

export const heroesApi = {
  categories: (q: PM.TownHeroCategoriesQuery = {}) => api.get<PM.TownHeroCategoriesResponse>("/api/public/town-hero-categories", { ...q }),
  list: (q: PM.TownHeroesListQuery, signal?: AbortSignal) => api.get<PM.TownHeroesListResponse>("/api/user/town-heroes", { take: HEROES_PAGE, ...q }, signal),
  /** Public strip (featured first). `hearted` is always false here. */
  highlights: (q: PM.TownHeroHighlightsQuery = {}) => api.get<PM.TownHeroHighlightsResponse>("/api/public/town-heroes", { take: 6, ...q }),
  detail: (slug: string) => api.get<PM.TownHeroDetailResponse>(`/api/user/town-heroes/${e(slug)}`),
  nominate: (b: PM.NominateTownHeroRequest) => api.post<PM.NominateTownHeroResponse>("/api/user/town-heroes", b),
  /** Toggle (not idempotent). APPROVED heroes only. */
  heart: (id: string) => api.post<PM.TownHeroHeartResponse>(`/api/user/town-heroes/${e(id)}/heart`),
};
