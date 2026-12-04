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
export const STREAK_KINDS: readonly { kind: Account.AccountStreakKind; label: Msg; emoji: string; unit: Msg; unitOne: Msg }[] = [
  { kind: "SOBER", label: msg("mobile.progress.kindSober", "Sober"), emoji: "🌱", unit: msg("mobile.progress.unitSober", "days sober"), unitOne: msg("mobile.progress.unitSoberOne", "day sober") },
  { kind: "MEDITATION", label: msg("mobile.progress.kindMeditation", "Meditation"), emoji: "🕯️", unit: msg("mobile.progress.unitMeditation", "days meditating"), unitOne: msg("mobile.progress.unitMeditationOne", "day meditating") },
  { kind: "VOLUNTEERING", label: msg("mobile.progress.kindVolunteering", "Volunteering"), emoji: "🤝", unit: msg("mobile.progress.unitVolunteering", "days volunteering"), unitOne: msg("mobile.progress.unitVolunteeringOne", "day volunteering") },
  { kind: "JOURNALING", label: msg("mobile.progress.kindJournaling", "Journaling"), emoji: "📓", unit: msg("mobile.progress.unitJournaling", "days journaling"), unitOne: msg("mobile.progress.unitJournalingOne", "day journaling") },
  { kind: "CUSTOM", label: msg("mobile.progress.kindCustom", "Something else"), emoji: "⭐", unit: msg("mobile.progress.unitDays", "days"), unitOne: msg("mobile.progress.unitDaysOne", "day") },
];

/**
 * A streak's name and unit in the app language, built from `kind` (the server's
 * `name` / `unit` are English). A member's own `label` is never translated.
 */
export function streakText(
  streak: { kind: Account.AccountStreakKind; label: string | null; name: string; unit: string; days: number },
  t: TFunction,
): { name: string; unit: string } {
  const k = STREAK_KINDS.find((x) => x.kind === streak.kind);
  if (!k) return { name: streak.label ?? streak.name, unit: streak.unit };
  return { name: streak.label ?? t.msg(k.label), unit: t.msg(streak.days === 1 ? k.unitOne : k.unit) };
}

export const BADGE_GROUPS: readonly { group: Account.AccountBadgeGroup; label: Msg; emoji: string }[] = [
  { group: "recovery", label: msg("mobile.progress.badgeGroupRecovery", "Recovery"), emoji: "🌿" },
  { group: "writing", label: msg("mobile.progress.badgeGroupWriting", "Writing"), emoji: "✍️" },
  { group: "community", label: msg("mobile.progress.badgeGroupCommunity", "Community"), emoji: "💬" },
  { group: "action", label: msg("mobile.progress.badgeGroupAction", "Taking action"), emoji: "🚶" },
];

/**
 * Badge names and descriptions in the app language, keyed by slug. Mirrors the
 * server registry (worldwecare.com/src/lib/badges.ts), whose text is English.
 * Literal keys so `i18n:extract` sees them; unknown slugs keep the server text.
 */
const BADGE_TEXT: Readonly<Record<string, { name: Msg; description: Msg }>> = {
  "sober-30": { name: msg("mobile.progress.badgeSober30Name", "Thirty days"), description: msg("mobile.progress.badgeSober30Desc", "Thirty days on your sobriety streak.") },
  "sober-90": { name: msg("mobile.progress.badgeSober90Name", "Ninety days"), description: msg("mobile.progress.badgeSober90Desc", "Ninety days. That is a season of your life.") },
  "sober-365": { name: msg("mobile.progress.badgeSober365Name", "A year"), description: msg("mobile.progress.badgeSober365Desc", "A full year sober.") },
  "started-again": { name: msg("mobile.progress.badgeStartedAgainName", "Started again"), description: msg("mobile.progress.badgeStartedAgainDesc", "You reset a streak and kept going. That is the hard part.") },
  "first-entry": { name: msg("mobile.progress.badgeFirstEntryName", "First words"), description: msg("mobile.progress.badgeFirstEntryDesc", "You wrote your first private journal entry.") },
  "journal-30": { name: msg("mobile.progress.badgeJournal30Name", "Thirty entries"), description: msg("mobile.progress.badgeJournal30Desc", "Thirty entries in your journal.") },
  "opened-up": { name: msg("mobile.progress.badgeOpenedUpName", "Opened up"), description: msg("mobile.progress.badgeOpenedUpDesc", "You shared something from your journal.") },
  "grateful-10": { name: msg("mobile.progress.badgeGrateful10Name", "Ten gratitudes"), description: msg("mobile.progress.badgeGrateful10Desc", "Ten posts on the gratitude wall.") },
  "first-post": { name: msg("mobile.progress.badgeFirstPostName", "Said hello"), description: msg("mobile.progress.badgeFirstPostDesc", "Your first post in the community.") },
  "first-reply": { name: msg("mobile.progress.badgeFirstReplyName", "First reply"), description: msg("mobile.progress.badgeFirstReplyDesc", "You answered somebody.") },
  "crisis-responder": { name: msg("mobile.progress.badgeCrisisResponderName", "There at 2am"), description: msg("mobile.progress.badgeCrisisResponderDesc", "You replied in a crisis room.") },
  "hero-spotter": { name: msg("mobile.progress.badgeHeroSpotterName", "Hero spotter"), description: msg("mobile.progress.badgeHeroSpotterDesc", "A Town Hero you nominated was published.") },
  "showed-up": { name: msg("mobile.progress.badgeShowedUpName", "Showed up"), description: msg("mobile.progress.badgeShowedUpDesc", "You said yes to a real event.") },
  "petition-starter": { name: msg("mobile.progress.badgePetitionStarterName", "Asked for change"), description: msg("mobile.progress.badgePetitionStarterDesc", "You started a petition.") },
  "gave": { name: msg("mobile.progress.badgeGaveName", "Gave"), description: msg("mobile.progress.badgeGaveDesc", "You supported a cause with a donation.") },
};

export function badgeText(badge: { slug: string; name: string; description?: string | null }, t: TFunction): { name: string; description: string } {
  const known = BADGE_TEXT[badge.slug];
  if (!known) return { name: badge.name, description: badge.description ?? "" };
  return { name: t.msg(known.name), description: t.msg(known.description) };
}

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
