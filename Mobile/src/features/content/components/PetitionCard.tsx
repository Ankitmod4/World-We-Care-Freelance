/**
 * Petition card for lists (browse, mine, Discover) plus the shared progress
 * bar and status helpers used by the petition screens.
 */
import { View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { getT, useT } from "@/lib/i18n";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Avatar, Card, Icon, StatusPill } from "@/ui";
import type { Content as C } from "@/types/api-types";
import { Cover } from "./Cover";
import { compact, daysLeft } from "../format";

/** Status / deadline label and colour for a petition (Design.md §7 status pill). */
export function petitionState(p: Pick<C.PetitionCard, "status" | "open" | "closesAt">): { label: string; color: string } {
  const t = getT();
  if (p.status === "PENDING") return { label: t("mobile.petitions.statusPending", "In review"), color: statusColors.warning };
  if (p.status === "REJECTED") return { label: t("mobile.petitions.statusRejected", "Not approved"), color: statusColors.danger };
  if (p.status === "CLOSED") return { label: t("mobile.petitions.statusClosed", "Closed"), color: statusColors.neutral };
  if (!p.open) return { label: t("mobile.petitions.statusEnded", "Ended"), color: statusColors.neutral };
  const d = daysLeft(p.closesAt);
  if (d === null) return { label: t("mobile.petitions.statusOpen", "Open"), color: statusColors.success };
  if (d <= 0) return { label: t("mobile.petitions.lastDay", "Last day"), color: statusColors.danger };
  return { label: t.plural("mobile.petitions.daysLeft", d, { one: "{count} day left", other: "{count} days left" }), color: d <= 7 ? statusColors.warning : statusColors.success };
}

export interface PetitionProgressProps {
  count: number;
  goal: number | null;
  /** Taller bar + bigger numbers for the detail page. */
  large?: boolean;
}

/** Signatures toward the goal (or just the count when there is no goal). */
export function PetitionProgress({ count, goal, large }: PetitionProgressProps) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("petitions");
  const pct = goal ? Math.min(1, count / goal) : 0;
  const reached = !!goal && count >= goal;
  const label = goal
    ? t("mobile.petitions.progressOfGoal", "{count} of {goal} signatures", { count: t.number(count), goal: t.number(goal) })
    : t.plural("mobile.petitions.signaturesCount", count, { one: "{count} signature", other: "{count} signatures" });

  return (
    <View style={{ gap: spacing.xs }} accessible accessibilityLabel={reached ? t("mobile.petitions.goalReachedA11y", "{label}. Goal reached", { label }) : label}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: spacing.xs }}>
        <AppText style={{ fontSize: large ? 24 : 15, lineHeight: large ? 30 : 20, fontWeight: "700", color: a.text, fontVariant: ["tabular-nums"] }}>
          {large ? t.number(count) : compact(count)}
        </AppText>
        <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
          {goal
            ? t("mobile.petitions.ofGoalSignatures", "of {goal} signatures", { goal: large ? t.number(goal) : compact(goal) })
            : t.plural("mobile.petitions.signatureWord", count, { one: "signature", other: "signatures" })}
        </AppText>
        {goal ? (
          <AppText variant="caption" style={{ fontWeight: "700", color: reached ? statusColors.success : a.text }}>
            {reached ? t("mobile.petitions.goalReached", "Goal reached 🎉") : `${Math.round(pct * 100)}%`}
          </AppText>
        ) : null}
      </View>
      {goal ? (
        <View style={{ height: large ? 12 : 8, borderRadius: radius.pill, backgroundColor: alpha(a.color, "22"), overflow: "hidden" }}>
          <LinearGradient
            colors={[a.color, reached ? statusColors.success : a.strong]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{ width: `${Math.max(pct * 100, count > 0 ? 3 : 0)}%`, height: "100%", borderRadius: radius.pill }}
          />
        </View>
      ) : (
        <View style={{ height: 2, backgroundColor: colors.borderSoft }} />
      )}
    </View>
  );
}

export interface PetitionCardProps {
  petition: C.PetitionCard;
  onPress?: () => void;
}

export function PetitionCard({ petition: p, onPress }: PetitionCardProps) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("petitions");
  const state = petitionState(p);
  const signatures = p.goal
    ? t("mobile.petitions.progressOfGoal", "{count} of {goal} signatures", { count: t.number(p.signatureCount), goal: t.number(p.goal) })
    : t.plural("mobile.petitions.signaturesCount", p.signatureCount, { one: "{count} signature", other: "{count} signatures" });
  const emoji = p.category?.emoji ?? a.emoji;

  return (
    <Card
      onPress={onPress}
      color={a.color}
      padding={0}
      style={{ overflow: "hidden", gap: 0 }}
      accessibilityLabel={`${p.title}. ${t("mobile.petitions.toTarget", "To {target}", { target: p.target })}. ${signatures}. ${state.label}`}
    >
      <Cover uri={p.coverUrl ?? p.video?.posterUrl ?? p.photos[0]?.url} emoji={emoji} palette={a} aspectRatio={16 / 8} rounded={0} alt={p.title}>
        <View style={{ position: "absolute", top: spacing.sm, left: spacing.sm, right: spacing.sm, flexDirection: "row", gap: spacing.xs, alignItems: "flex-start" }}>
          {p.category ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.glassOnMedia }}>
              <AppText style={{ fontSize: 11, lineHeight: 14, fontWeight: "700", color: colors.onHero }} numberOfLines={1}>
                {p.category.emoji ? `${p.category.emoji} ` : ""}
                {p.category.name}
              </AppText>
            </View>
          ) : null}
          <View style={{ flex: 1 }} />
          {p.video ? (
            <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: colors.glassOnMedia }}>
              <Icon name="play-arrow" size={16} color={colors.onHero} />
            </View>
          ) : null}
          <View style={{ borderRadius: radius.pill, backgroundColor: colors.surface }}>
            <StatusPill label={state.label} color={state.color} />
          </View>
        </View>
      </Cover>

      <View style={{ padding: spacing.md, gap: spacing.sm }}>
        <View style={{ gap: spacing.xxs }}>
          <AppText variant="cardTitle" numberOfLines={2}>
            {p.title}
          </AppText>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
            <Icon name="account-balance" size={15} color={a.text} />
            <AppText variant="caption" tone="muted" numberOfLines={1} style={{ flex: 1 }}>
              {t("mobile.petitions.toTargetLabel", "To: {target}", { target: p.target })}
            </AppText>
          </View>
        </View>
        {p.summary ? (
          <AppText variant="caption" tone="muted" numberOfLines={2}>
            {p.summary}
          </AppText>
        ) : null}
        <PetitionProgress count={p.signatureCount} goal={p.goal} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Avatar uri={p.creatorAvatar} name={p.creatorName} size={22} color={a.color} />
          <AppText variant="caption" tone="muted" numberOfLines={1} style={{ flex: 1 }}>
            {t("mobile.petitions.byCreator", "by {name}", { name: p.creatorName })}
          </AppText>
          {p.isMine ? <StatusPill label={t("mobile.petitions.yours", "Yours")} color={a.strong} /> : null}
          {p.reactionCount > 0 ? (
            <AppText variant="caption" tone="muted">
              💛 {compact(p.reactionCount)}
            </AppText>
          ) : null}
        </View>
      </View>
    </Card>
  );
}
