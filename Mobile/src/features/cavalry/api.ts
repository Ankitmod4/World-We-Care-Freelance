/**
 * Cavalry (Rescue and First Responders): the member's side. Contract: the
 * Cavalry namespace in @/types/api-types. Rules: worldwecare.com/src/lib/cavalry.ts,
 * aid-requests.ts, broadcast-rules.ts and emergency-numbers.ts.
 *
 *   GET /api/user/cavalry[?country=XX] → HubResponse (public; signed-in members get their own state)
 *   GET /api/user/cavalry/section/rescue | /responders → SectionPageResponse (public)
 *   POST /api/user/cavalry/availability { available }   → AvailabilityResponse (verified responders)
 *
 * Help requests (Rescue) and incident reports (First Responders):
 *   GET    /api/user/cavalry/requests?section=&status=&kind=&countryId=&urgency=&q=&sort=&mine=1&volunteering=1&cursor=
 *                                                                → AidListResponse (public)
 *   POST   /api/user/cavalry/requests                            → 201 AidItemResponse (OPEN, or PENDING when held)
 *   GET    /api/user/cavalry/requests/[id]                       → AidItemResponse
 *   PATCH  /api/user/cavalry/requests/[id]                       → AidItemResponse (author)
 *   POST   /api/user/cavalry/requests/[id]/status                → AidItemResponse (author)
 *   POST   /api/user/cavalry/requests/[id]/volunteer             → AidItemResponse (offer / respond)
 *   DELETE /api/user/cavalry/requests/[id]/volunteer             → AidItemResponse (withdraw)
 *   POST   /api/user/cavalry/requests/[id]/volunteers/[vid]      → AidItemResponse (author: accept / decline)
 *   POST   /api/user/cavalry/requests/[id]/updates               → AidItemResponse
 *   DELETE /api/user/cavalry/requests/[id]/updates/[updateId]    → AidItemResponse (your own)
 *   POST   /api/user/cavalry/requests/[id]/report                → AidReportResponse
 *   GET    /api/user/cavalry/requests/[id]/donations             → AidGiftSummary (the organisation that posted it)
 *   GET    /api/user/cavalry/profile/[userId]                    → ProfileResponse (verified responder / organisation sections)
 *
 * The emergency number follows the member's profile country on the server.
 * The app has no device-region helper, so `?country=` is not sent.
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Cavalry as Cv, MessagingLive as L } from "@/types/api-types";

const e = encodeURIComponent;

/** List filters. Empty strings mean "no filter". */
export interface AidFilters {
  section: L.CavalrySection;
  /** done = resolved or closed; completed = resolved only; closed = closed without being resolved. */
  status: "active" | "done" | "completed" | "closed" | "all";
  kind: string;
  urgency: Cv.AidUrgency | "";
  /** Location-based (PDF 3.1): one country, or "" for all. */
  countryId?: string;
  q: string;
  sort: "new" | "urgent";
  mine: boolean;
  volunteering: boolean;
  /** "Near me": nearest first within 100 km. The position is sent with the query only, never saved. */
  near?: { lat: number; lng: number } | null;
}

/** Query keys for the module. ["cavalry"] refreshes everything. */
export const cavalryKeys = {
  all: ["cavalry"] as const,
  hub: ["cavalry", "hub"] as const,
  section: (s: L.CavalrySection) => ["cavalry", "section", s] as const,
  requests: ["cavalry", "requests"] as const,
  requestList: (f: AidFilters) =>
    ["cavalry", "requests", "list", f.section, f.status, f.kind, f.urgency, f.countryId ?? "", f.q, f.sort, f.mine, f.volunteering, f.near ? `${f.near.lat},${f.near.lng}` : ""] as const,
  request: (id: string) => ["cavalry", "request", id] as const,
};

export const cavalryApi = {
  hub: (signal?: AbortSignal) => api.get<Cv.HubResponse>("/api/user/cavalry", undefined, signal),
  section: (s: L.CavalrySection, signal?: AbortSignal) =>
    api.get<Cv.SectionPageResponse>(`/api/user/cavalry/section/${s === "RESCUE" ? "rescue" : "responders"}`, undefined, signal),
  availability: (available: boolean) => api.post<Cv.AvailabilityResponse>("/api/user/cavalry/availability", { available }),
  requests: (f: Partial<AidFilters> & { cursor?: string }, signal?: AbortSignal) =>
    api.get<Cv.AidListResponse>(
      "/api/user/cavalry/requests",
      {
        section: f.section,
        status: f.status && f.status !== "active" ? f.status : undefined,
        kind: f.kind || undefined,
        urgency: f.urgency || undefined,
        countryId: f.countryId || undefined,
        q: f.q || undefined,
        sort: f.sort && f.sort !== "new" ? f.sort : undefined,
        mine: f.mine ? "1" : undefined,
        volunteering: f.volunteering ? "1" : undefined,
        lat: f.near ? f.near.lat.toFixed(2) : undefined,
        lng: f.near ? f.near.lng.toFixed(2) : undefined,
        cursor: f.cursor,
      },
      signal,
    ),
  request: (id: string, signal?: AbortSignal) => api.get<Cv.AidItemResponse>(`/api/user/cavalry/requests/${e(id)}`, undefined, signal),
  create: (b: Cv.AidRequestInput) => api.post<Cv.AidItemResponse>("/api/user/cavalry/requests", b),
  update: (id: string, b: Partial<Omit<Cv.AidRequestInput, "section">>) => api.patch<Cv.AidItemResponse>(`/api/user/cavalry/requests/${e(id)}`, b),
  status: (id: string, b: Cv.AidStatusRequest) => api.post<Cv.AidItemResponse>(`/api/user/cavalry/requests/${e(id)}/status`, b),
  volunteer: (id: string, b: Cv.AidVolunteerRequest) => api.post<Cv.AidItemResponse>(`/api/user/cavalry/requests/${e(id)}/volunteer`, b),
  withdraw: (id: string) => api.delete<Cv.AidItemResponse>(`/api/user/cavalry/requests/${e(id)}/volunteer`),
  decide: (id: string, volunteerId: string, b: Cv.AidVolunteerDecision) =>
    api.post<Cv.AidItemResponse>(`/api/user/cavalry/requests/${e(id)}/volunteers/${e(volunteerId)}`, b),
  addUpdate: (id: string, b: Cv.AidUpdateRequest) => api.post<Cv.AidItemResponse>(`/api/user/cavalry/requests/${e(id)}/updates`, b),
  removeUpdate: (id: string, updateId: string) => api.delete<Cv.AidItemResponse>(`/api/user/cavalry/requests/${e(id)}/updates/${e(updateId)}`),
  report: (id: string, b: Cv.AidReportRequest) => api.post<Cv.AidReportResponse>(`/api/user/cavalry/requests/${e(id)}/report`, b),
  gifts: (id: string, signal?: AbortSignal) => api.get<Cv.AidGiftSummary>(`/api/user/cavalry/requests/${e(id)}/donations`, undefined, signal),
  profile: (userId: string, signal?: AbortSignal) => api.get<Cv.ProfileResponse>(`/api/user/cavalry/profile/${e(userId)}`, undefined, signal),
};

/** Gifts towards one of your Rescue requests (verified organisations). */
export const useAidGifts = (id: string, enabled: boolean) =>
  useQuery({ queryKey: ["cavalry", "gifts", id] as const, queryFn: ({ signal }) => cavalryApi.gifts(id, signal), enabled: !!id && enabled });

/** The verified responder / organisation sections of a profile. Most members have neither. */
export const useCavalryProfile = (userId: string) =>
  useQuery({
    queryKey: ["cavalry", "profile", userId] as const,
    queryFn: ({ signal }) => cavalryApi.profile(userId, signal),
    enabled: !!userId,
    retry: false,
    staleTime: 5 * 60_000,
  });

/** Live sections refresh as often as Live home (30 s). */
const HUB_POLL_MS = 30_000;

/** The hub: both live sections, emergency numbers, rooms, organisations and your verification. */
export const useCavalryHub = () =>
  useQuery({ queryKey: cavalryKeys.hub, queryFn: ({ signal }) => cavalryApi.hub(signal), refetchInterval: HUB_POLL_MS });

/** One section's own page (Rescue or First Responders). */
export const useCavalrySection = (s: L.CavalrySection) =>
  useQuery({ queryKey: cavalryKeys.section(s), queryFn: ({ signal }) => cavalryApi.section(s, signal), refetchInterval: HUB_POLL_MS });

/** A verified responder's "Available now" switch (turns itself off after 12 hours). */
export function useSetAvailability() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (available: boolean) => cavalryApi.availability(available),
    onSuccess: (d) => {
      qc.setQueryData<Cv.SectionPageResponse>(cavalryKeys.section("FIRST_RESPONDERS"), (old) =>
        old?.me.responder ? { ...old, me: { ...old.me, responder: { ...old.me.responder, availableUntil: d.availableUntil } } } : old,
      );
      void qc.invalidateQueries({ queryKey: cavalryKeys.section("FIRST_RESPONDERS") });
    },
  });
}

/** Used on the emergency card when the hub can't load: 112 works from most mobile phones. */
export const FALLBACK_EMERGENCY: Cv.EmergencyNumbers = { country: null, general: "112", fallback: true, alternate: "911" };

/* ── help requests and incident reports ────────────────────── */

/** Puts a fresh detail in the cache; lists and the hub refetch (counts, order and status may have moved). */
function storeRequest(qc: QueryClient, item: Cv.AidRequestDetail) {
  qc.setQueryData(cavalryKeys.request(item.id), item);
  void qc.invalidateQueries({ queryKey: cavalryKeys.requests });
  void qc.invalidateQueries({ queryKey: cavalryKeys.hub });
  void qc.invalidateQueries({ queryKey: ["cavalry", "section"] });
}

/** A section's requests, 20 per cursor page. */
export function useAidRequests(f: AidFilters) {
  const q = useInfiniteQuery({
    queryKey: cavalryKeys.requestList(f),
    queryFn: ({ pageParam, signal }) => cavalryApi.requests({ ...f, cursor: pageParam }, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  return { ...q, items: q.data?.pages.flatMap((p) => p.items) ?? [] };
}

/** One request with its updates, volunteers and what you may do (`me`). */
export const useAidRequest = (id: string) =>
  useQuery({ queryKey: cavalryKeys.request(id), queryFn: async ({ signal }) => (await cavalryApi.request(id, signal)).item, enabled: !!id });

/** Ask for help / report an incident. */
export function useCreateAidRequest() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (b: Cv.AidRequestInput) => cavalryApi.create(b), onSuccess: ({ item }) => storeRequest(qc, item) });
}

/** Change your own request (only the fields you send). */
export function useUpdateAidRequest(id: string) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (b: Partial<Omit<Cv.AidRequestInput, "section">>) => cavalryApi.update(id, b), onSuccess: ({ item }) => storeRequest(qc, item) });
}

/** Every action on the detail page returns the request; this keeps the cache in step. */
function useAidAction<V>(fn: (v: V) => Promise<Cv.AidItemResponse>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: ({ item }) => storeRequest(qc, item) });
}

/** Author: open / in progress / resolved / closed, with an optional note. */
export const useAidStatus = (id: string) => useAidAction((b: Cv.AidStatusRequest) => cavalryApi.status(id, b));
/** Offer to help (Rescue) or respond (First Responders). */
export const useAidVolunteer = (id: string) => useAidAction((b: Cv.AidVolunteerRequest) => cavalryApi.volunteer(id, b));
/** Withdraw your offer. */
export const useAidWithdraw = (id: string) => useAidAction((_: void) => cavalryApi.withdraw(id));
/** Author: accept or decline an offer. */
export const useAidDecide = (id: string) => useAidAction((v: { volunteerId: string; action: Cv.AidVolunteerDecision["action"] }) => cavalryApi.decide(id, v.volunteerId, { action: v.action }));
/** Post an update on the timeline. */
export const useAidAddUpdate = (id: string) => useAidAction((b: Cv.AidUpdateRequest) => cavalryApi.addUpdate(id, b));
/** Delete your own update. */
export const useAidRemoveUpdate = (id: string) => useAidAction((updateId: string) => cavalryApi.removeUpdate(id, updateId));
