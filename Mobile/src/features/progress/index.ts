/**
 * Progress, badges and streaks. Contract: worldwecare.com/docs/features/account.md (Progress).
 * Days are counted in UTC by the server; the start day counts as day 1.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, queryKeys, request } from "@/lib/api";
import { msg, type Msg, type TFunction } from "@/lib/i18n";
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

/** Picker options (unit and emoji mirror the server registry). Labels: `t.msg(k.label)`. */
export const STREAK_KINDS: readonly { kind: Account.AccountStreakKind; label: Msg; emoji: string; unit: Msg }[] = [
  { kind: "SOBER", label: msg("mobile.progress.kindSober", "Sober"), emoji: "🌱", unit: msg("mobile.progress.unitSober", "days sober") },
  { kind: "MEDITATION", label: msg("mobile.progress.kindMeditation", "Meditation"), emoji: "🕯️", unit: msg("mobile.progress.unitMeditation", "days meditating") },
  { kind: "VOLUNTEERING", label: msg("mobile.progress.kindVolunteering", "Volunteering"), emoji: "🤝", unit: msg("mobile.progress.unitVolunteering", "days volunteering") },
  { kind: "JOURNALING", label: msg("mobile.progress.kindJournaling", "Journaling"), emoji: "📓", unit: msg("mobile.progress.unitJournaling", "days journaling") },
  { kind: "CUSTOM", label: msg("mobile.progress.kindCustom", "Something else"), emoji: "⭐", unit: msg("mobile.progress.unitDays", "days") },
];

/**
 * A streak's name and unit in the app language, built from `kind` (the server's
 * `name` / `unit` are English). A member's own `label` is never translated.
 */
export function streakText(
  streak: { kind: Account.AccountStreakKind; label: string | null; name: string; unit: string },
  t: TFunction,
): { name: string; unit: string } {
  const k = STREAK_KINDS.find((x) => x.kind === streak.kind);
  if (!k) return { name: streak.label ?? streak.name, unit: streak.unit };
  return { name: streak.label ?? t.msg(k.label), unit: t.msg(k.unit) };
}

export const BADGE_GROUPS: readonly { group: Account.AccountBadgeGroup; label: Msg; emoji: string }[] = [
  { group: "recovery", label: msg("mobile.progress.badgeGroupRecovery", "Recovery"), emoji: "🌿" },
  { group: "writing", label: msg("mobile.progress.badgeGroupWriting", "Writing"), emoji: "✍️" },
  { group: "community", label: msg("mobile.progress.badgeGroupCommunity", "Community"), emoji: "💬" },
  { group: "action", label: msg("mobile.progress.badgeGroupAction", "Taking action"), emoji: "🚶" },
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
