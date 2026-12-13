/**
 * Cavalry (Rescue and First Responders): the member's side. Contract: the
 * Cavalry namespace in @/types/api-types. Rules: worldwecare.com/src/lib/cavalry.ts,
 * broadcast-rules.ts and emergency-numbers.ts.
 *
 *   GET /api/user/cavalry[?country=XX] → HubResponse (public; signed-in members get their own state)
 *
 * The emergency number follows the member's profile country on the server.
 * The app has no device-region helper, so `?country=` is not sent.
 */
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Cavalry as Cv } from "@/types/api-types";

/** Query keys for the module. ["cavalry"] refreshes everything. */
export const cavalryKeys = {
  all: ["cavalry"] as const,
  hub: ["cavalry", "hub"] as const,
};

export const cavalryApi = {
  hub: (signal?: AbortSignal) => api.get<Cv.HubResponse>("/api/user/cavalry", undefined, signal),
};

/** Live sections refresh as often as Live home (30 s). */
const HUB_POLL_MS = 30_000;

/** The hub: both live sections, emergency numbers, rooms, organisations and your verification. */
export const useCavalryHub = () =>
  useQuery({ queryKey: cavalryKeys.hub, queryFn: ({ signal }) => cavalryApi.hub(signal), refetchInterval: HUB_POLL_MS });

/** Used on the emergency card when the hub can't load: 112 works from most mobile phones. */
export const FALLBACK_EMERGENCY: Cv.EmergencyNumbers = { country: null, general: "112", fallback: true, alternate: "911" };
