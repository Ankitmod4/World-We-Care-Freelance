/**
 * Saved posts, articles and clips. Contract: worldwecare.com/docs/features/account.md (Saved).
 * Posts: cursor pages. Articles / clips: newest 50, no paging.
 */
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { api, queryKeys } from "@/lib/api";
import type { Account } from "@/types/api-types";

export const savedApi = {
  posts: (cursor?: string, signal?: AbortSignal) =>
    api.get<Account.AccountFeedPage>("/api/user/saved", { cursor, limit: 20 }, signal),
  articles: () => api.get<Account.AccountSavedArticlesResponse>("/api/user/saved/articles"),
  clips: () => api.get<Account.AccountSavedClipsResponse>("/api/user/saved/clips"),
};

export function useSavedPosts() {
  const q = useInfiniteQuery({
    queryKey: queryKeys.saved.posts,
    queryFn: ({ pageParam, signal }) => savedApi.posts(pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  return { ...q, posts: q.data?.pages.flatMap((p) => p.items) ?? [] };
}

export function useSavedArticles(enabled: boolean) {
  return useQuery({ queryKey: queryKeys.saved.articles, queryFn: async () => (await savedApi.articles()).articles, enabled });
}

export function useSavedClips(enabled: boolean) {
  return useQuery({ queryKey: queryKeys.saved.clips, queryFn: async () => (await savedApi.clips()).clips, enabled });
}
