import { View } from "react-native";
import { router } from "expo-router";
import { BADGE_GROUPS, badgeText, streakText, todayUtc, useProgress, useRemoveStreak, useUpdateStreak } from "@/features/progress";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, areas, statusColors, useArea, useTheme, useTintedFill } from "@/theme";
import {
  AppText,
  Emoji,
  Button,
  Card,
  EmptyState,
  ErrorView,
  GroupHeading,
  LoadingView,
  Page,
  SectionHeader,
  StatTile,
  StatusPill,
  toast,
} from "@/ui";
import type { Account } from "@/types/api-types";

function StreakCard({ streak }: { streak: Account.AccountStreak }) {
  const { spacing } = useTheme();
  const a = useArea("progress");
  const t = useT();
  const update = useUpdateStreak();
  const remove = useRemoveStreak();
  const busy = update.isPending || remove.isPending;
  const text = streakText(streak, t);

  const reset = async () => {
    const ok = await confirmAction({
      title: t("mobile.progress.resetConfirmTitle", "Start again today?"),
      message: t.plural("mobile.progress.resetConfirmMessage", Math.max(streak.bestDays, streak.days), {
        one: "Your best of {count} day is kept. Starting again takes courage.",
        other: "Your best of {count} days is kept. Starting again takes courage.",
      }),
      confirmText: t("mobile.progress.startAgain", "Start again"),
    });
    if (!ok) return;
    update.mutate(
      { id: streak.id, body: { reset: true, startedOn: todayUtc() } },
      { onSuccess: () => toast(t("mobile.progress.resetDone", "Day 1 again — you've got this"), "success"), onError: (e) => toast(errorMessage(e), "error") },
    );
  };

  /** archive=true archives (banks the best run); false deletes for good. */
  const removeStreak = async (archive: boolean) => {
    const ok = await confirmAction({
      title: archive
        ? t("mobile.progress.archiveConfirmTitle", "Archive this streak?")
        : t("mobile.progress.deleteConfirmTitle", "Delete this streak?"),
      message: archive
        ? t("mobile.progress.archiveConfirmMessage", "It stops showing on your profile. Badges you earned are kept.")
        : t("mobile.progress.deleteConfirmMessage", "This permanently deletes the streak and its history."),
      confirmText: archive ? t("mobile.progress.archive", "Archive") : t("mobile.progress.delete", "Delete"),
      destructive: !archive,
    });
    if (!ok) return;
    remove.mutate(
      { id: streak.id, archive },
      { onSuccess: () => toast(archive ? t("mobile.progress.archived", "Streak archived.") : t("mobile.progress.deleted", "Streak deleted."), "success"), onError: (e) => toast(errorMessage(e), "error") },
    );
  };

  return (
    <Card color={a.color} tinted={!streak.archived}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: alpha(a.color, "26") }}>
          <Emoji size="lg">{streak.emoji}</Emoji>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="cardTitle">{text.name}</AppText>
          <AppText variant="stat" style={{ color: a.text, fontVariant: ["tabular-nums"] }}>
            {t.number(streak.days)} <AppText variant="caption" tone="muted">{text.unit}</AppText>
          </AppText>
        </View>
        <View style={{ alignItems: "flex-end", gap: spacing.xs }}>
          {streak.archived ? <StatusPill label={t("mobile.progress.archivedPill", "Archived")} color={statusColors.neutral} /> : null}
          <StatusPill label={streak.isPublic ? t("mobile.progress.public", "Public") : t("mobile.progress.private", "Private")} color={streak.isPublic ? statusColors.success : statusColors.neutral} />
        </View>
      </View>
      <AppText variant="caption" tone="muted">
        {t.plural(
          "mobile.progress.bestStarted",
          Math.max(streak.bestDays, streak.days),
          { one: "Best {count} day · started {date}", other: "Best {count} days · started {date}" },
          { date: t.date(`${streak.startedOn}T00:00:00Z`, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) },
        )}
        {streak.resetCount > 0
          ? t("mobile.progress.startedAgainCount", " · started again {count}×", { count: t.number(streak.resetCount) })
          : ""}
      </AppText>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {!streak.archived ? (
          <>
            <Button title={t("mobile.progress.startAgain", "Start again")} icon="restart-alt" variant="tonal" size="sm" color={a.color} textColor={a.text} disabled={busy} onPress={() => void reset()} />
            <Button title={t("mobile.progress.edit", "Edit")} icon="edit" variant="tonal" size="sm" color={a.color} textColor={a.text} disabled={busy} onPress={() => router.push({ pathname: "/progress/streak", params: { id: streak.id } })} />
          </>
        ) : null}
        {!streak.archived ? (
          <Button title={t("mobile.progress.archive", "Archive")} icon="archive" variant="ghost" size="sm" color={areas.settings.color} disabled={busy} onPress={() => void removeStreak(true)} />
        ) : null}
        <Button title={t("mobile.progress.delete", "Delete")} icon="delete-outline" variant="ghost" size="sm" color={statusColors.danger} disabled={busy} onPress={() => void removeStreak(false)} />
      </View>
    </Card>
  );
}

function BadgeTile({ badge }: { badge: Account.AccountBadgeProgress }) {
  const { colors, spacing, radius } = useTheme();
  const tinted = useTintedFill();
  const a = useArea("progress");
  const t = useT();
  const earned = !!badge.earnedAt;
  const text = badgeText(badge, t);
  return (
    <View
      accessible
      accessibilityLabel={
        earned
          ? t("mobile.progress.badgeEarnedA11y", "{name}. {description}. Earned", { name: text.name, description: text.description.replace(/\.$/, "") })
          : t("mobile.progress.badgeNotEarnedA11y", "{name}. {description}. Not earned yet", { name: text.name, description: text.description.replace(/\.$/, "") })
      }
      style={{
        flexBasis: "47%",
        flexGrow: 1,
        padding: spacing.md,
        gap: spacing.xs,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: earned ? alpha(a.color, "55") : colors.border,
        backgroundColor: earned ? tinted(a.color, "12") : colors.surface,
        opacity: earned ? 1 : 0.6,
      }}
    >
      <Emoji size="lg">{earned ? badge.emoji : "🔒"}</Emoji>
      <AppText variant="label">{text.name}</AppText>
      <AppText variant="caption" tone="muted">
        {text.description}
      </AppText>
      {earned && badge.earnedAt ? (
        <AppText variant="micro" style={{ color: a.text, letterSpacing: 0 }}>
          {t("mobile.progress.earnedOn", "Earned {date}", { date: t.date(badge.earnedAt, { day: "numeric", month: "short", year: "numeric" }) })}
        </AppText>
      ) : null}
    </View>
  );
}

export default function ProgressScreen() {
  const { spacing } = useTheme();
  const a = useArea("progress");
  const t = useT();
  const progress = useProgress();

  const data = progress.data;
  const active = data?.streaks.filter((s) => !s.archived) ?? [];
  const archived = data?.streaks.filter((s) => s.archived) ?? [];
  const earned = data?.badges.filter((b) => b.earnedAt).length ?? 0;

  return (
    <Page
      area="progress"
      title={t("mobile.progress.title", "Your progress")}
      subtitle={t("mobile.progress.subtitle", "Every day counts. Starting again counts too.")}
      action={{ label: t("mobile.progress.addStreak", "Streak"), icon: "add", onPress: () => router.push("/progress/streak") }}
      refreshing={progress.isRefetching}
      onRefresh={() => void progress.refetch()}
    >
      {progress.isPending ? (
        <LoadingView />
      ) : progress.isError || !data ? (
        <ErrorView error={progress.error} onRetry={() => progress.refetch()} />
      ) : (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <StatTile emoji="🔥" value={t.number(active.length)} label={t.plural("mobile.progress.activeStreakLabel", active.length, { one: "Active streak", other: "Active streaks" })} color={a.color} />
            <StatTile emoji="🏅" value={t("mobile.progress.badgesValue", "{earned}/{total}", { earned: t.number(earned), total: t.number(data.badges.length) })} label={t("mobile.progress.badges", "Badges")} color={areas.notifications.color} />
            <StatTile emoji="📓" value={t.number(data.journalDays)} label={t.plural("mobile.progress.journalDayLabel", data.journalDays, { one: "Journal day", other: "Journal days" })} color={areas.journal.color} onPress={() => router.push("/journal")} />
          </View>

          <View style={{ gap: spacing.md }}>
            <SectionHeader emoji="🔥" title={t("mobile.progress.streaksHeading", "Streaks")} actionLabel={t("mobile.progress.startOne", "Start one")} onAction={() => router.push("/progress/streak")} color={a.text} />
            {active.length === 0 ? (
              <EmptyState
                emoji="🌱"
                title={t("mobile.progress.emptyTitle", "Track something that matters to you")}
                message={t("mobile.progress.emptyMessage", "Sober days, meditation, volunteering — or anything you choose.")}
                color={a.color}
                actionLabel={t("mobile.progress.startStreak", "Start a streak")}
                onAction={() => router.push("/progress/streak")}
              />
            ) : (
              active.map((s) => <StreakCard key={s.id} streak={s} />)
            )}
            {archived.length ? (
              <>
                <GroupHeading label={t("mobile.progress.archivedHeading", "Archived")} count={archived.length} color={a.text} />
                {archived.map((s) => (
                  <StreakCard key={s.id} streak={s} />
                ))}
              </>
            ) : null}
          </View>

          <View style={{ gap: spacing.md }}>
            <SectionHeader emoji="🏅" title={t("mobile.progress.badgesHeading", "Badges")} />
            {BADGE_GROUPS.map((g) => {
              const badges = data.badges.filter((b) => b.group === g.group);
              if (!badges.length) return null;
              return (
                <View key={g.group} style={{ gap: spacing.sm }}>
                  <GroupHeading emoji={g.emoji} label={t.msg(g.label)} count={badges.filter((b) => b.earnedAt).length} color={a.text} />
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                    {badges.map((b) => (
                      <BadgeTile key={b.slug} badge={b} />
                    ))}
                  </View>
                </View>
              );
            })}
          </View>

          <AppText variant="caption" tone="muted" align="center">
            {t("mobile.progress.rollover", "Days roll over at 00:00 UTC.")}
          </AppText>
        </>
      )}
    </Page>
  );
}
