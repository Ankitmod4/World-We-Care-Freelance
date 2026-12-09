/**
 * Progress: your main streak on the coin photo, your other streaks as tiles,
 * "+ New streak", then badges and archived streaks. Tapping a streak opens it
 * (edit, start again, archive, delete).
 */
import { View, Pressable, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { BADGE_GROUPS, badgeText, streakText, useProgress } from "@/features/progress";
import { useT, type TFunction } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { ART, AppText, Button, Emoji, ErrorView, GroupHeading, LoadingView, Page, ProgressBar, useCardLook } from "@/ui";
import type { Account } from "@/types/api-types";

/** Day counts that earn a badge (server registry) for sober streaks; round numbers for the rest. */
const SOBER_MILESTONES: readonly { days: number; slug: string }[] = [
  { days: 30, slug: "sober-30" },
  { days: 90, slug: "sober-90" },
  { days: 365, slug: "sober-365" },
];
const OTHER_MILESTONES: readonly number[] = [7, 30, 60, 90, 180, 365, 500, 1000];

function nextMilestone(s: Account.AccountStreak, t: TFunction, badges: Account.AccountBadgeProgress[]): { at: number; from: number; line: string } | null {
  const left = (at: number) => at - s.days;
  if (s.kind === "SOBER") {
    const i = SOBER_MILESTONES.findIndex((m) => m.days > s.days);
    const m = SOBER_MILESTONES[i];
    if (!m) return null;
    const badge = badges.find((b) => b.slug === m.slug);
    const name = badge ? badgeText(badge, t).name : t.plural("mobile.progress.daysN", m.days, { one: "{count} day", other: "{count} days" });
    return {
      at: m.days,
      from: i > 0 ? SOBER_MILESTONES[i - 1]!.days : 0,
      line: t.plural("mobile.progress.daysToBadge", left(m.days), { one: "{count} day to your “{badge}” badge", other: "{count} days to your “{badge}” badge" }, { badge: name }),
    };
  }
  const i = OTHER_MILESTONES.findIndex((m) => m > s.days);
  const at = OTHER_MILESTONES[i];
  if (!at) return null;
  return {
    at,
    from: i > 0 ? OTHER_MILESTONES[i - 1]! : 0,
    line: t.plural("mobile.progress.daysToMilestone", left(at), { one: "{count} day to {target} days", other: "{count} days to {target} days" }, { target: t.number(at) }),
  };
}

const openStreak = (s: Account.AccountStreak) => router.push({ pathname: "/progress/streak", params: { id: s.id } });

/** The coin photo with the main streak (p34). */
function HeroStreak({ streak, badges }: { streak: Account.AccountStreak | undefined; badges: Account.AccountBadgeProgress[] }) {
  const { spacing, radius } = useTheme();
  const t = useT();
  const text = streak ? streakText(streak, t) : null;
  const next = streak ? nextMilestone(streak, t, badges) : null;
  const since = streak ? t.date(`${streak.startedOn}T00:00:00Z`, { day: "numeric", month: "short", timeZone: "UTC" }) : "";
  const label = streak && text ? `${t.number(streak.days)} ${text.unit}` : t("mobile.progress.emptyTitle", "Track something that matters to you");
  return (
    <Pressable
      onPress={streak ? () => openStreak(streak) : () => router.push("/progress/streak")}
      accessibilityRole="button"
      accessibilityLabel={streak ? t("mobile.progress.heroA11y", "{label}. Open this streak", { label }) : label}
      style={({ pressed }) => ({
        borderRadius: radius.xl,
        overflow: "hidden",
        minHeight: 168,
        boxShadow: "0 18px 40px -18px rgba(76,60,190,0.55)",
        transform: [{ scale: pressed ? 0.985 : 1 }],
      })}
    >
      <Image source={ART.coin} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" accessibilityIgnoresInvertColors />
      <LinearGradient colors={["rgba(14,10,30,0.42)", "rgba(14,10,30,0.55)", "rgba(14,10,30,0.7)"]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
      <View style={{ alignItems: "center", paddingTop: spacing.lg + 2, paddingBottom: spacing.lg, paddingHorizontal: spacing.lg + 2, gap: 2 }}>
        {streak && text ? (
          <>
            <AppText style={{ color: "#F0CB82", fontSize: 11.5, lineHeight: 15, fontWeight: "600", letterSpacing: 2, textTransform: "uppercase" }} align="center">
              {text.unit}
            </AppText>
            <AppText display style={{ color: "#ffffff", fontSize: 58, lineHeight: 66, fontVariant: ["tabular-nums"] }}>
              {t.number(streak.days)}
            </AppText>
            <AppText align="center" style={{ color: "rgba(255,255,255,0.92)", fontSize: 14.5, lineHeight: 20 }}>
              {t("mobile.progress.sinceBest", "since {date} · Best run: {best}", { date: since, best: t.number(Math.max(streak.bestDays, streak.days)) })}
            </AppText>
            {next ? (
              <View style={{ alignSelf: "stretch", gap: spacing.sm, marginTop: spacing.md }}>
                <ProgressBar value={(streak.days - next.from) / (next.at - next.from)} height={8} accessibilityLabel={next.line} />
                <AppText align="center" style={{ color: "#ffffff", fontSize: 13.5, lineHeight: 18 }}>
                  {next.line}
                </AppText>
              </View>
            ) : null}
          </>
        ) : (
          <View style={{ alignItems: "center", gap: spacing.sm, paddingVertical: spacing.lg }}>
            <AppText style={{ color: "#F0CB82", fontSize: 11.5, lineHeight: 15, fontWeight: "600", letterSpacing: 2, textTransform: "uppercase" }}>
              {t("mobile.progress.dayOne", "Day one")}
            </AppText>
            <AppText display align="center" style={{ color: "#ffffff", fontSize: 24, lineHeight: 30 }}>
              {label}
            </AppText>
            <AppText align="center" style={{ color: "rgba(255,255,255,0.9)", fontSize: 14, lineHeight: 19 }}>
              {t("mobile.progress.emptyMessage", "Sober days, meditation, volunteering — or anything you choose.")}
            </AppText>
          </View>
        )}
      </View>
    </Pressable>
  );
}

/** Serif number over a muted name (the smaller streak tiles). */
function Tile({ value, label, onPress, muted, a11y }: { value: string; label: string; onPress: () => void; muted?: boolean; a11y: string }) {
  const { spacing, colors, motion } = useTheme();
  const card = useCardLook();
  const { fontScale } = useWindowDimensions();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={({ pressed }) => ({
        ...card,
        flexGrow: 1,
        flexBasis: "40%",
        minWidth: Math.round(130 * Math.max(1, fontScale)),
        paddingHorizontal: spacing.lg - 2,
        paddingVertical: spacing.md + 2,
        gap: 2,
        opacity: muted ? 0.7 : 1,
        transform: [{ scale: pressed ? motion.pressScale.card : 1 }],
      })}
    >
      <AppText display style={{ fontSize: 24, lineHeight: 30, color: colors.text, fontVariant: ["tabular-nums"] }}>
        {value}
      </AppText>
      <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 18 }}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** Compact glass pill per badge: gold icon when earned, a faded lock when not. */
function BadgePill({ badge }: { badge: Account.AccountBadgeProgress }) {
  const { spacing, gold, colors, radius } = useTheme();
  const card = useCardLook();
  const t = useT();
  const earned = !!badge.earnedAt;
  const text = badgeText(badge, t);
  const description = text.description.replace(/\.$/, "");
  return (
    <View
      accessible
      accessibilityLabel={
        earned && badge.earnedAt
          ? t("mobile.progress.badgeEarnedOnA11y", "{name}. {description}. Earned {date}", { name: text.name, description, date: t.date(badge.earnedAt, { day: "numeric", month: "short", year: "numeric" }) })
          : t("mobile.progress.badgeNotEarnedA11y", "{name}. {description}. Not earned yet", { name: text.name, description })
      }
      style={[card, { flexDirection: "row", alignItems: "center", gap: spacing.xs + 2, minHeight: 36, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.pill, opacity: earned ? 1 : 0.5 }]}
    >
      <Emoji size={15} color={earned ? gold : colors.textSubtle}>
        {earned ? badge.emoji : "🔒"}
      </Emoji>
      <AppText style={{ fontSize: 13, lineHeight: 18, fontWeight: "500" }}>{text.name}</AppText>
    </View>
  );
}

export default function ProgressScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const progress = useProgress();

  const data = progress.data;
  const active = (data?.streaks.filter((s) => !s.archived) ?? []).slice().sort((a, b) => b.days - a.days);
  const archived = data?.streaks.filter((s) => s.archived) ?? [];
  // The sober count leads when there is one (the designs' coin); otherwise the longest.
  const main = active.find((s) => s.kind === "SOBER") ?? active[0];
  const rest = active.filter((s) => s !== main);
  const earned = data?.badges.filter((b) => b.earnedAt).length ?? 0;

  return (
    <Page area="progress" title={t("mobile.progress.titleShort", "Progress")} refreshing={progress.isRefetching} onRefresh={() => void progress.refetch()}>
      {progress.isPending ? (
        <LoadingView />
      ) : progress.isError || !data ? (
        <ErrorView error={progress.error} onRetry={() => progress.refetch()} />
      ) : (
        <>
          <HeroStreak streak={main} badges={data.badges} />

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md - 1 }}>
            {rest.map((s) => {
              const text = streakText(s, t);
              return <Tile key={s.id} value={t.number(s.days)} label={text.name} onPress={() => openStreak(s)} a11y={t("mobile.progress.tileA11y", "{name}: {days} {unit}. Open this streak", { name: text.name, days: t.number(s.days), unit: text.unit })} />;
            })}
            <Tile
              value={t.number(data.journalDays)}
              label={t.plural("mobile.progress.journalDayLabel", data.journalDays, { one: "Journal day", other: "Journal days" })}
              onPress={() => router.push("/journal")}
              a11y={t.plural("mobile.progress.journalDaysA11y", data.journalDays, { one: "{count} journal day. Open your journal", other: "{count} journal days. Open your journal" })}
            />
          </View>

          <Button title={t("mobile.progress.newStreak", "+ New streak")} variant="secondary" onPress={() => router.push("/progress/streak")} />

          <View style={{ gap: spacing.md }}>
            <GroupHeading label={t("mobile.progress.badgesHeading", "Badges")} />
            <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 18, marginTop: -spacing.xs }}>
              {t("mobile.progress.badgesEarned", "{earned} of {total} earned", { earned: t.number(earned), total: t.number(data.badges.length) })}
            </AppText>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {[...data.badges].sort((x, y) => Number(!!y.earnedAt) - Number(!!x.earnedAt) || BADGE_GROUPS.findIndex((g) => g.group === x.group) - BADGE_GROUPS.findIndex((g) => g.group === y.group)).map((b) => (
                <BadgePill key={b.slug} badge={b} />
              ))}
            </View>
          </View>

          {archived.length ? (
            <View style={{ gap: spacing.md }}>
              <GroupHeading label={t("mobile.progress.archivedHeading", "Archived")} count={archived.length} />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md - 1 }}>
                {archived.map((s) => {
                  const text = streakText(s, t);
                  return (
                    <Tile
                      key={s.id}
                      muted
                      value={t.number(Math.max(s.bestDays, s.days))}
                      label={t("mobile.progress.archivedBest", "{name} · best run", { name: text.name })}
                      onPress={() => openStreak(s)}
                      a11y={t("mobile.progress.archivedTileA11y", "{name}, archived. Best run {days}. Open", { name: text.name, days: t.number(Math.max(s.bestDays, s.days)) })}
                    />
                  );
                })}
              </View>
            </View>
          ) : null}

          <AppText variant="caption" tone="muted" align="center">
            {t("mobile.progress.rollover", "Days roll over at 00:00 UTC.")}
          </AppText>
        </>
      )}
    </Page>
  );
}
