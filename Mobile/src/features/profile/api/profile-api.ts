/**
 * Profile endpoints. Contract: worldwecare.com/docs/features/account.md (Profile + Navigation sections).
 */
import { api } from "@/lib/api";
import type { Account } from "@/types/api-types";

export const PROFILE_PAGE_SIZE = 20;

export const profileApi = {
  /** GET /api/user/profile/stats */
  stats: () => api.get<Account.AccountJourneyStatsResponse>("/api/user/profile/stats"),
  /** PATCH /api/user/profile */
  update: (body: Account.AccountUpdateProfileRequest) => api.patch<{ ok: true }>("/api/user/profile", body),
  /** GET /api/user/settings: email, country, "post anonymously by default". */
  settings: () => api.get<Account.AccountSettingsResponse>("/api/user/settings"),
  /** GET /api/user/profile/posts: my published posts (cursor). */
  myPosts: (cursor?: string, signal?: AbortSignal) =>
    api.get<Account.AccountFeedPage>("/api/user/profile/posts", { cursor, limit: PROFILE_PAGE_SIZE }, signal),
  /** GET /api/user/sidebar: stats, top streak, badges, joined rooms. */
  sidebar: () => api.get<Account.AccountSidebarResponse>("/api/user/sidebar"),
  /** GET /api/user/u/[id]: another member's public profile. 404 when missing/inactive/banned. */
  publicProfile: (id: string) => api.get<Account.AccountPublicProfileResponse>(`/api/user/u/${encodeURIComponent(id)}`),
  /** GET /api/user/u/[id]/posts: their non-anonymous posts (cursor). */
  publicPosts: (id: string, cursor?: string, signal?: AbortSignal) =>
    api.get<Account.AccountFeedPage>(`/api/user/u/${encodeURIComponent(id)}/posts`, { cursor, limit: PROFILE_PAGE_SIZE }, signal),
};
