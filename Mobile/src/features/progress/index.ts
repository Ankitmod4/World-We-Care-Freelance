/**
 * Progress, badges and streaks. Contract: worldwecare.com/docs/features/account.md (Progress).
 * Days are counted in UTC by the server; the start day counts as day 1.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, queryKeys, request } from "@/lib/api";
import type { Account } from "@/types/api-types";

export const progressApi = {
  overview: () => api.get<Account.AccountProgressResponse>("/api/user/progress"),
  start: (body: Account.AccountStartStreakRequest) => api.post<Account.AccountStreakResponse>("/api/user/streaks", body),
  update: (id: string, body: Account.AccountUpdateStreakRequest) =>
    api.patch<Account.AccountStreakResponse>(`/api/user/streaks/${encodeURIComponent(id)}`, body),
  /** Hard delete, or archive with ?archive=1. */
  remove: (id: string, archive: boolean) =>
    request<{ ok: true }>(`/api/user/streaks/${encodeURIComponent(id)}`, {
      method: "DELETE",
      query: archive ? ({ archive: "1" } satisfies Account.AccountDeleteStreakQuery) : undefined,
    }),
};

/** Picker options (unit and emoji mirror the server registry). */
export const STREAK_KINDS: readonly { kind: Account.AccountStreakKind; label: string; emoji: string; unit: string }[] = [
  { kind: "SOBER", label: "Sober", emoji: "🌱", unit: "days sober" },
  { kind: "MEDITATION", label: "Meditation", emoji: "🕯️", unit: "days meditating" },
  { kind: "VOLUNTEERING", label: "Volunteering", emoji: "🤝", unit: "days volunteering" },
  { kind: "JOURNALING", label: "Journaling", emoji: "📓", unit: "days journaling" },
  { kind: "CUSTOM", label: "Something else", emoji: "⭐", unit: "days" },
];

export const BADGE_GROUPS: readonly { group: Account.AccountBadgeGroup; label: string; emoji: string }[] = [
  { group: "recovery", label: "Recovery", emoji: "🌿" },
  { group: "writing", label: "Writing", emoji: "✍️" },
  { group: "community", label: "Community", emoji: "💬" },
  { group: "action", label: "Taking action", emoji: "🚶" },
];

/** Today's date as YYYY-MM-DD in UTC (what the server compares against). */
export function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export function useProgress() {
  return useQuery({ queryKey: queryKeys.progress.all, queryFn: progressApi.overview });
}

function useInvalidateProgress() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: queryKeys.progress.all });
    void qc.invalidateQueries({ queryKey: queryKeys.profile.sidebar });
  };
}

export function useStartStreak() {
  const invalidate = useInvalidateProgress();
  return useMutation({ mutationFn: progressApi.start, onSuccess: invalidate });
}

export function useUpdateStreak() {
  const invalidate = useInvalidateProgress();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Account.AccountUpdateStreakRequest }) => progressApi.update(id, body),
    onSuccess: invalidate,
  });
}

export function useRemoveStreak() {
  const invalidate = useInvalidateProgress();
  return useMutation({
    mutationFn: ({ id, archive }: { id: string; archive: boolean }) => progressApi.remove(id, archive),
    onSuccess: invalidate,
  });
}
