import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { queryKeys } from "@/lib/api";
import type { Account } from "@/types/api-types";
import { notificationsApi } from "../api/notifications-api";

/** The web polls every 30 s; so does the app while it's in the foreground. */
const POLL_MS = 30_000;

type Pages = InfiniteData<Account.AccountNotificationsResponse, string | undefined>;

export function useNotifications() {
  const q = useInfiniteQuery({
    queryKey: queryKeys.notifications.list,
    queryFn: ({ pageParam, signal }) => notificationsApi.list(pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    refetchInterval: POLL_MS,
  });
  return {
    ...q,
    items: q.data?.pages.flatMap((p) => p.items) ?? [],
    unread: q.data?.pages[0]?.unread ?? 0,
  };
}

/** Unread count for the tab badge (shares the inbox query and its polling). */
export function useUnreadCount(): number {
  return useNotifications().unread;
}

/** Mark some (or, with no ids, all) notifications read. Optimistic. */
export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids?: string[]) => notificationsApi.markRead(ids),
    onMutate: async (ids) => {
      await qc.cancelQueries({ queryKey: queryKeys.notifications.list });
      const prev = qc.getQueryData<Pages>(queryKeys.notifications.list);
      if (prev) {
        const target = ids ? new Set(ids) : null;
        let cleared = 0;
        const pages = prev.pages.map((page) => ({
          ...page,
          items: page.items.map((n) => {
            if (n.isRead || (target && !target.has(n.id))) return n;
            cleared += 1;
            return { ...n, isRead: true };
          }),
        }));
        const unread = target ? Math.max(0, (prev.pages[0]?.unread ?? 0) - cleared) : 0;
        qc.setQueryData<Pages>(queryKeys.notifications.list, {
          ...prev,
          pages: pages.map((p, i) => (i === 0 ? { ...p, unread } : p)),
        });
      }
      return { prev };
    },
    onError: (_e, _ids, ctx) => {
      if (ctx?.prev) qc.setQueryData(queryKeys.notifications.list, ctx.prev);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: queryKeys.notifications.list }),
  });
}
