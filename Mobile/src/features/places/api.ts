/**
 * Geography + Places Directory.
 * Contract: worldwecare.com/docs/features/places-money.md (Geography, Places)
 * plus the app endpoint GET /api/user/places/[slug] (PlacesMoney.PlaceDetailResponse).
 */
import { api } from "@/lib/api";
import type { PlacesMoney as PM } from "@/types/api-types";

const e = encodeURIComponent;

/** List page size (the web uses 50; max 200). */
export const PLACES_PAGE = 50;

export const geoApi = {
  /** Active countries, by name. (The auth feature's useCountries caches the same call.) */
  countries: () => api.get<PM.GeoCountriesResponse>("/api/public/geo/countries"),
  /** Active regions of one country; empty → the country has no regions. */
  states: (countryId: string) => api.get<PM.GeoStatesResponse>("/api/public/geo/states", { countryId }),
};

export const placesApi = {
  /** The 10 fixed type tiles with APPROVED counts (optionally for one country). */
  types: (q: PM.PlaceTypesQuery = {}) => api.get<PM.PlaceTypesResponse>("/api/public/place-types", { ...q }),
  list: (q: PM.PlacesListQuery, signal?: AbortSignal) => api.get<PM.PlacesListResponse>("/api/user/places", { perPage: PLACES_PAGE, ...q }, signal),
  /** One APPROVED place by slug (counts a view). */
  detail: (slug: string) => api.get<PM.PlaceDetailResponse>(`/api/user/places/${e(slug)}`),
  submit: (b: PM.SubmitPlaceRequest) => api.post<PM.SubmitPlaceResponse>("/api/user/places", b),
  /** Toggle (not idempotent). */
  save: (id: string) => api.post<PM.PlaceSaveToggleResponse>(`/api/user/places/${e(id)}/save`),
  report: (id: string, b: PM.ReportPlaceRequest) => api.post<PM.ReportPlaceResponse>(`/api/user/places/${e(id)}/report`, b),
  filterSets: () => api.get<PM.PlaceFilterSetsResponse>("/api/user/places/filters"),
  saveFilterSet: (b: PM.SavePlaceFilterSetRequest) => api.post<PM.SavePlaceFilterSetResponse>("/api/user/places/filters", b),
  deleteFilterSet: (id: string) => api.delete<PM.PlacesOkResponse>(`/api/user/places/filters/${e(id)}`),
};
