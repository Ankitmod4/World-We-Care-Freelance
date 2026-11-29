/**
 * Private journal + daily reflection. Contract: worldwecare.com/docs/features/account.md (Journal).
 * Journal content is sensitive: it is only kept in memory (never persisted on the device).
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, queryKeys } from "@/lib/api";
import type { Account } from "@/types/api-types";

export const JOURNAL_MAX = 20_000;
export const REFLECTION_MAX = 2_000;

export const journalApi = {
  list: (cursor?: string, signal?: AbortSignal) =>
    api.get<Account.AccountJournalPage>("/api/user/journal", { cursor, limit: 20 }, signal),
  create: (body: string) => api.post<Account.AccountJournalEntryResponse>("/api/user/journal", { body } satisfies Account.AccountJournalWriteRequest),
  update: (id: string, body: string) =>
    api.patch<Account.AccountJournalEntryResponse>(`/api/user/journal/${encodeURIComponent(id)}`, { body } satisfies Account.AccountJournalWriteRequest),
  remove: (id: string) => api.delete<{ ok: true }>(`/api/user/journal/${encodeURIComponent(id)}`),
  share: (id: string, isAnonymous: boolean) =>
    api.post<Account.AccountJournalShareResponse>(`/api/user/journal/${encodeURIComponent(id)}/share`, {
      isAnonymous,
    } satisfies Account.AccountJournalShareRequest),
  reflection: () => api.get<Account.AccountDailyReflectionResponse>("/api/user/daily-reflection"),
  saveReflection: (body: Account.AccountSaveReflectionRequest) =>
    api.post<Account.AccountSaveReflectionResponse>("/api/user/daily-reflection", body),
};

export function useJournal() {
  const q = useInfiniteQuery({
    queryKey: queryKeys.journal.list,
    queryFn: ({ pageParam, signal }) => journalApi.list(pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  return { ...q, entries: q.data?.pages.flatMap((p) => p.entries) ?? [], total: q.data?.pages[0]?.total ?? 0 };
}

/** Finds an entry already loaded in the journal list (edit screen). */
export function useJournalEntry(id: string | undefined): Account.AccountJournalEntry | undefined {
  const { entries } = useJournal();
  return id ? entries.find((e) => e.id === id) : undefined;
}

function useInvalidateJournal() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: queryKeys.journal.all });
    void qc.invalidateQueries({ queryKey: queryKeys.progress.all });
    void qc.invalidateQueries({ queryKey: queryKeys.profile.sidebar });
  };
}

export function useSaveJournalEntry() {
  const invalidate = useInvalidateJournal();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: string }) => (id ? journalApi.update(id, body) : journalApi.create(body)),
    onSuccess: invalidate,
  });
}

export function useDeleteJournalEntry() {
  const invalidate = useInvalidateJournal();
  return useMutation({ mutationFn: journalApi.remove, onSuccess: invalidate });
}

export function useShareJournalEntry() {
  const invalidate = useInvalidateJournal();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, isAnonymous }: { id: string; isAnonymous: boolean }) => journalApi.share(id, isAnonymous),
    onSuccess: () => {
      invalidate();
      void qc.invalidateQueries({ queryKey: queryKeys.feed.all });
      void qc.invalidateQueries({ queryKey: queryKeys.profile.myPosts });
    },
  });
}

export function useDailyReflection() {
  return useQuery({ queryKey: queryKeys.journal.reflection, queryFn: journalApi.reflection });
}

export function useSaveReflection() {
  const invalidate = useInvalidateJournal();
  return useMutation({ mutationFn: journalApi.saveReflection, onSuccess: invalidate });
}
