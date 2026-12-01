import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/api";
import { useSession } from "@/features/auth";
import type { Account } from "@/types/api-types";
import { profileApi } from "../api/profile-api";

/** The signed-in member's profile comes from the session store (loaded at startup). */
export function useMe() {
  return useSession((s) => s.user);
}

export function useJourneyStats() {
  return useQuery({
    queryKey: queryKeys.profile.stats,
    queryFn: async () => (await profileApi.stats()).stats,
  });
}

/** The member's settings (country, anonymous-by-default). Cached; changes rarely. */
export function useMySettings() {
  return useQuery({
    queryKey: queryKeys.profile.settings,
    queryFn: async () => (await profileApi.settings()).settings,
    staleTime: 5 * 60_000,
  });
}

export function useSidebar() {
  return useQuery({ queryKey: queryKeys.profile.sidebar, queryFn: profileApi.sidebar });
}

export function useMyPosts() {
  const q = useInfiniteQuery({
    queryKey: queryKeys.profile.myPosts,
    queryFn: ({ pageParam, signal }) => profileApi.myPosts(pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  return { ...q, posts: q.data?.pages.flatMap((p) => p.items) ?? [] };
}

export function usePublicProfile(id: string) {
  return useQuery({ queryKey: queryKeys.profile.user(id), queryFn: () => profileApi.publicProfile(id), enabled: !!id });
}

export function usePublicPosts(id: string) {
  const q = useInfiniteQuery({
    queryKey: queryKeys.profile.userPosts(id),
    queryFn: ({ pageParam, signal }) => profileApi.publicPosts(id, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: !!id,
  });
  return { ...q, posts: q.data?.pages.flatMap((p) => p.items) ?? [] };
}

export function useUpdateProfile() {
  const refresh = useSession((s) => s.refresh);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Account.AccountUpdateProfileRequest) => profileApi.update(body),
    onSuccess: async () => {
      await refresh();
      void qc.invalidateQueries({ queryKey: queryKeys.profile.sidebar });
    },
  });
}
