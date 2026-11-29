import { View } from "react-native";
import { router } from "expo-router";
import { BADGE_GROUPS, todayUtc, useProgress, useRemoveStreak, useUpdateStreak } from "@/features/progress";
import { errorMessage } from "@/lib/api";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, areas, statusColors, useArea, useTheme } from "@/theme";
import {
  AppText,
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
  const update = useUpdateStreak();
  const remove = useRemoveStreak();
  const busy = update.isPending || remove.isPending;

  const reset = async () => {
    const ok = await confirmAction({
      title: "Start again today?",
      message: `Your best of ${Math.max(streak.bestDays, streak.days)} days is kept. Starting again takes courage. 💚`,
      confirmText: "Start again",
    });
    if (!ok) return;
    update.mutate(
      { id: streak.id, body: { reset: true, startedOn: todayUtc() } },
      { onSuccess: () => toast("Day 1 again — you've got this 🌱", "success"), onError: (e) => toast(errorMessage(e), "error") },
    );
  };

  const archive = async () => {
    const ok = await confirmAction({
      title: streak.archived ? "Delete this streak?" : "Archive this streak?",
      message: streak.archived
        ? "This permanently deletes the streak and its history."
        : "It stops showing on your profile. Badges you earned are kept.",
      confirmText: streak.archived ? "Delete" : "Archive",
      destructive: streak.archived,
    });
    if (!ok) return;
    remove.mutate(
      { id: streak.id, archive: !streak.archived },
      { onSuccess: () => toast(streak.archived ? "Streak deleted." : "Streak archived.", "success"), onError: (e) => toast(errorMessage(e), "error") },
    );
  };

  return (
    <Card color={a.color} tinted={!streak.archived}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: alpha(a.color, "26") }}>
          <AppText style={{ fontSize: 26, lineHeight: 32 }}>{streak.emoji}</AppText>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="cardTitle">{streak.label ?? streak.name}</AppText>
          <AppText style={{ fontSize: 22, lineHeight: 28, fontWeight: "700", color: a.text, fontVariant: ["tabular-nums"] }}>
            {streak.days} <AppText variant="caption" tone="muted">{streak.unit}</AppText>
          </AppText>
        </View>
        <View style={{ alignItems: "flex-end", gap: spacing.xs }}>
          {streak.archived ? <StatusPill label="Archived" color={statusColors.neutral} /> : null}
          <StatusPill label={streak.isPublic ? "Public" : "Private"} color={streak.isPublic ? statusColors.success : statusColors.neutral} />
        </View>
      </View>
      <AppText variant="caption" tone="muted">
        Best {Math.max(streak.bestDays, streak.days)} days · started {new Date(`${streak.startedOn}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}
        {streak.resetCount > 0 ? ` · started again ${streak.resetCount}×` : ""}
      </AppText>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {!streak.archived ? (
          <>
            <Button title="Start again" icon="restart-alt" variant="tonal" size="sm" color={a.color} textColor={a.text} disabled={busy} onPress={() => void reset()} />
            <Button title="Edit" icon="edit" variant="tonal" size="sm" color={a.color} textColor={a.text} disabled={busy} onPress={() => router.push({ pathname: "/progress/streak", params: { id: streak.id } })} />
          </>
        ) : null}
        <Button title={streak.archived ? "Delete" : "Archive"} icon={streak.archived ? "delete-outline" : "archive"} variant="ghost" size="sm" color={streak.archived ? statusColors.danger : areas.settings.color} disabled={busy} onPress={() => void archive()} />
      </View>
    </Card>
  );
}

function BadgeTile({ badge }: { badge: Account.AccountBadgeProgress }) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("progress");
  const earned = !!badge.earnedAt;
  return (
    <View
      accessibilityLabel={`${badge.name}. ${badge.description}. ${earned ? "Earned" : "Not earned yet"}`}
      style={{
        flexBasis: "47%",
        flexGrow: 1,
        padding: spacing.md,
        gap: spacing.xs,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: earned ? alpha(a.color, "55") : colors.border,
        backgroundColor: earned ? alpha(a.color, "12") : colors.surface,
        opacity: earned ? 1 : 0.6,
      }}
    >
      <AppText style={{ fontSize: 26, lineHeight: 32 }}>{earned ? badge.emoji : "🔒"}</AppText>
      <AppText variant="label">{badge.name}</AppText>
      <AppText variant="caption" tone="muted" numberOfLines={2}>
        {badge.description}
      </AppText>
      {earned && badge.earnedAt ? (
        <AppText variant="micro" style={{ color: a.text, letterSpacing: 0 }}>
          Earned {new Date(badge.earnedAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
        </AppText>
      ) : null}
    </View>
  );
}

export default function ProgressScreen() {
  const { spacing } = useTheme();
  const a = useArea("progress");
  const progress = useProgress();

  const data = progress.data;
  const active = data?.streaks.filter((s) => !s.archived) ?? [];
  const archived = data?.streaks.filter((s) => s.archived) ?? [];
  const earned = data?.badges.filter((b) => b.earnedAt).length ?? 0;

  return (
    <Page
      area="progress"
      title="Your progress 🌱"
      subtitle="Every day counts. Starting again counts too."
      action={{ label: "Streak", icon: "add", onPress: () => router.push("/progress/streak") }}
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
            <StatTile emoji="🔥" value={active.length} label="Active streaks" color={a.color} />
            <StatTile emoji="🏅" value={`${earned}/${data.badges.length}`} label="Badges" color={areas.notifications.color} />
            <StatTile emoji="📓" value={data.journalDays} label="Journal days" color={areas.journal.color} onPress={() => router.push("/journal")} />
          </View>

          <View style={{ gap: spacing.md }}>
            <SectionHeader title="Streaks 🔥" actionLabel="Start one" onAction={() => router.push("/progress/streak")} color={a.text} />
            {active.length === 0 ? (
              <EmptyState
                emoji="🌱"
                title="Track something that matters to you"
                message="Sober days, meditation, volunteering — or anything you choose."
                color={a.color}
                actionLabel="Start a streak"
                onAction={() => router.push("/progress/streak")}
              />
            ) : (
              active.map((s) => <StreakCard key={s.id} streak={s} />)
            )}
            {archived.length ? (
              <>
                <GroupHeading label="Archived" count={archived.length} color={a.text} />
                {archived.map((s) => (
                  <StreakCard key={s.id} streak={s} />
                ))}
              </>
            ) : null}
          </View>

          <View style={{ gap: spacing.md }}>
            <SectionHeader title="Badges 🏅" />
            {BADGE_GROUPS.map((g) => {
              const badges = data.badges.filter((b) => b.group === g.group);
              if (!badges.length) return null;
              return (
                <View key={g.group} style={{ gap: spacing.sm }}>
                  <GroupHeading label={`${g.emoji} ${g.label}`} count={badges.filter((b) => b.earnedAt).length} color={a.text} />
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
            Days roll over at 00:00 UTC.
          </AppText>
        </>
      )}
    </Page>
  );
}
