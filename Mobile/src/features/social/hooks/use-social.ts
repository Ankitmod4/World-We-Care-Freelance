import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/api";
import { useSession } from "@/features/auth";
import { socialApi } from "../api/social-api";

export function useFollowers(id: string) {
  return useQuery({ queryKey: queryKeys.social.followers(id), queryFn: async () => (await socialApi.followers(id)).users, enabled: !!id });
}

export function useFollowing(id: string) {
  return useQuery({ queryKey: queryKeys.social.following(id), queryFn: async () => (await socialApi.following(id)).users, enabled: !!id });
}

export function useFollowSuggestions() {
  return useQuery({ queryKey: queryKeys.social.suggestions, queryFn: async () => (await socialApi.suggestions()).people });
}

export function useMembers(q: string, country: string) {
  const query = useInfiniteQuery({
    queryKey: queryKeys.social.members(q, country),
    queryFn: ({ pageParam, signal }) => socialApi.members({ q: q || undefined, country: country || undefined, cursor: pageParam }, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    placeholderData: (prev) => prev, // keep showing results while a new search loads (no flicker)
  });
  return { ...query, members: query.data?.pages.flatMap((p) => p.items) ?? [] };
}

export function useBlocks() {
  return useQuery({ queryKey: queryKeys.social.blocks, queryFn: async () => (await socialApi.blocks()).blocked });
}

/**
 * Is the signed-in member following `userId`? The public-profile API doesn't
 * say, so it's derived from my own following list (capped at 200 by the server).
 */
export function useIsFollowing(userId: string): boolean | undefined {
  const me = useSession((s) => s.user);
  const following = useFollowing(me?.id ?? "");
  if (!following.data) return undefined;
  return following.data.some((u) => u.id === userId);
}

export function useIsBlocked(userId: string): boolean | undefined {
  const blocks = useBlocks();
  if (!blocks.data) return undefined;
  return blocks.data.some((b) => b.userId === userId);
}

/** Follow / unfollow. Callers update their UI optimistically; this refreshes every list after. */
export function useFollow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, follow }: { userId: string; follow: boolean }) => socialApi.follow(userId, follow),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.social.all });
      void qc.invalidateQueries({ queryKey: ["profile"] });
    },
  });
}

export function useBlock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, block }: { userId: string; block: boolean }) => socialApi.block(userId, block),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.social.all });
      void qc.invalidateQueries({ queryKey: queryKeys.settings.all });
      void qc.invalidateQueries({ queryKey: ["profile"] });
      void qc.invalidateQueries({ queryKey: queryKeys.feed.all });
    },
  });
}
