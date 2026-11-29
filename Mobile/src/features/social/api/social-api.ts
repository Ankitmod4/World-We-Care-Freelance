/**
 * Social endpoints. Contract: worldwecare.com/docs/features/account.md (Social section).
 */
import { api } from "@/lib/api";
import type { Account } from "@/types/api-types";

export const MEMBERS_PAGE_SIZE = 24;

export const socialApi = {
  /** POST /api/user/follow {userId, follow}: idempotent. */
  follow: (userId: string, follow: boolean) =>
    api.post<Account.AccountFollowResponse>("/api/user/follow", { userId, follow } satisfies Account.AccountFollowRequest),
  /** GET /api/user/follow/suggestions: up to 3 people with a reason. */
  suggestions: () => api.get<Account.AccountFollowSuggestionsResponse>("/api/user/follow/suggestions"),
  /** GET /api/user/members?q&country&cursor&limit: most-followed first. Note: `country`, not `countryId`. */
  members: (query: Account.AccountMembersQuery, signal?: AbortSignal) =>
    api.get<Account.AccountMembersResponse>("/api/user/members", { limit: MEMBERS_PAGE_SIZE, ...query }, signal),
  /** GET /api/user/u/[id]/followers: capped at 200, no paging. */
  followers: (id: string) => api.get<Account.AccountFollowListResponse>(`/api/user/u/${encodeURIComponent(id)}/followers`),
  /** GET /api/user/u/[id]/following: capped at 200, no paging. */
  following: (id: string) => api.get<Account.AccountFollowListResponse>(`/api/user/u/${encodeURIComponent(id)}/following`),
  /** POST /api/user/block {userId, block}: blocking also removes follows both ways. */
  block: (userId: string, block: boolean) =>
    api.post<Account.AccountBlockResponse>("/api/user/block", { userId, block } satisfies Account.AccountBlockRequest),
  /** GET /api/user/blocks */
  blocks: () => api.get<Account.AccountBlocksResponse>("/api/user/blocks"),
};
