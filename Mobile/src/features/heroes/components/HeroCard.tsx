import { memo } from "react";
import { Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Cover } from "@/features/content";
import { safeHex } from "@/features/places";
import { useT } from "@/lib/i18n";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Icon, StatusPill } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";
import { useHeroHeart } from "../hooks";

/** The category's colour as "#RRGGBB" (area colour when missing/invalid). */
export function useCategoryColor(c: PM.TownHeroCategoryRef | { color: string | null }) {
  const a = useArea("heroes");
  return safeHex(c.color, a.color);
}

/** Coloured category tag: emoji + name on a tint. */
export function CategoryTag({ category }: { category: PM.TownHeroCategoryRef }) {
  const { colors, spacing, radius } = useTheme();
  const c = useCategoryColor(category);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: alpha(c, "22"), borderWidth: 1, borderColor: alpha(c, "55") }}>
      {category.emoji ? (
        <AppText style={{ fontSize: 12, lineHeight: 16 }} accessibilityElementsHidden importantForAccessibility="no">
          {category.emoji}
        </AppText>
      ) : null}
      <AppText style={{ fontSize: 11, lineHeight: 14, fontWeight: "700", color: colors.text }}>{category.name}</AppText>
    </View>
  );
}

/** "Pending review" / "Not approved" badge for the nominator's own cards. */
export function HeroStatusPill({ status }: { status: PM.TownHeroStatus }) {
  const t = useT();
  if (status === "PENDING") return <StatusPill label={t("mobile.heroes.pendingReview", "⏳ Pending review")} color={statusColors.warning} />;
  if (status === "REJECTED") return <StatusPill label={t("mobile.heroes.notApproved", "Not approved")} color={statusColors.danger} />;
  return null;
}

/** 44pt heart pill with count. Only APPROVED heroes can be hearted. */
export function HeartButton({ hero, large }: { hero: PM.TownHero; large?: boolean }) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("heroes");
  const t = useT();
  const heart = useHeroHeart(hero);
  const can = hero.status === "APPROVED";
  const hearts = t.plural("mobile.heroes.heartCount", heart.count, { one: "{count} heart", other: "{count} hearts" });
  const count = t.number(heart.count);
  return (
    <Pressable
      onPress={() => void heart.toggle()}
      disabled={!can || heart.pending}
      accessibilityRole="button"
      accessibilityState={{ selected: heart.on, disabled: !can || heart.pending }}
      accessibilityLabel={
        can
          ? heart.on
            ? t("mobile.heroes.heartOnA11y", "You cheered for {name}. {hearts}", { name: hero.heroName, hearts })
            : t("mobile.heroes.heartOffA11y", "Cheer for {name}. {hearts}", { name: hero.heroName, hearts })
          : t("mobile.heroes.heartLockedA11y", "{hearts}. Hearts open once approved", { hearts })
      }
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xs,
        minHeight: 44,
        minWidth: 44,
        paddingHorizontal: large ? spacing.lg : spacing.md,
        borderRadius: radius.pill,
        backgroundColor: heart.on ? alpha(statusColors.danger, "1F") : colors.surfaceMuted,
        borderWidth: 1,
        borderColor: heart.on ? alpha(statusColors.danger, "55") : colors.border,
        opacity: can ? 1 : 0.6,
        transform: [{ scale: pressed ? 0.94 : 1 }],
      })}
    >
      <AppText style={{ fontSize: large ? 20 : 16, lineHeight: large ? 26 : 20 }} accessibilityElementsHidden importantForAccessibility="no">
        {heart.on ? "❤️" : "🤍"}
      </AppText>
      <AppText variant="label" style={{ color: heart.on ? a.text : colors.textMuted, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
        {large
          ? heart.on
            ? t("mobile.heroes.thanksSent", "Thank you sent · {count}", { count })
            : heart.count
              ? t("mobile.heroes.sayThanksCount", "Say thanks · {count}", { count })
              : t("mobile.heroes.sayThanks", "Say thanks")
          : count}
      </AppText>
    </Pressable>
  );
}

export interface HeroCardProps {
  hero: PM.TownHero;
  onPress: () => void;
}

/** Wall card: photo (or category art), Featured ribbon, own-status badge, category, name, town, summary, heart. */
export const HeroCard = memo(function HeroCard({ hero: h, onPress }: HeroCardProps) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const where = h.town ? t("mobile.heroes.nameInTown", "{name}, {town}", { name: h.heroName, town: h.town }) : h.heroName;
  // Separate whole sentences, joined like before: "Name, Town. Category. Featured. Your nomination, pending review. Read their story"
  const cardA11y = [
    t("mobile.heroes.cardWhatA11y", "{where}. {category}.", { where, category: h.category.name }),
    h.isFeatured ? t("mobile.heroes.featuredA11y", "Featured.") : null,
    h.status === "PENDING" ? t("mobile.heroes.ownPendingA11y", "Your nomination, pending review.") : null,
    h.status === "REJECTED" ? t("mobile.heroes.ownRejectedA11y", "Your nomination, not approved.") : null,
    t("mobile.heroes.readStoryA11y", "Read their story"),
  ]
    .filter(Boolean)
    .join(" ");
  const a = useArea("heroes");
  const c = useCategoryColor(h.category);
  return (
    <View style={{ borderRadius: radius.xl - 2, borderWidth: 1, borderColor: h.isFeatured ? alpha(statusColors.gold, "66") : alpha(c, "40"), backgroundColor: colors.surface, overflow: "hidden" }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={cardA11y}
        style={({ pressed }) => ({ opacity: pressed ? 0.92 : 1 })}
      >
        <Cover uri={h.photoUrl} emoji={h.category.emoji ?? a.emoji} palette={{ color: c, deep: a.deep }} aspectRatio={16 / 10} rounded={0} alt={h.photoAlt || h.heroName}>
          {h.photoUrl ? <LinearGradient colors={[alpha(colors.text, "00"), colors.scrim]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "55%" }} pointerEvents="none" /> : null}
          <View style={{ position: "absolute", top: spacing.sm, left: spacing.sm, right: spacing.sm, flexDirection: "row", gap: spacing.xs, flexWrap: "wrap" }}>
            {h.isFeatured ? (
              <View style={{ paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.surface }}>
                <AppText style={{ fontSize: 11, lineHeight: 14, fontWeight: "700", color: statusColors.gold }}>{t("mobile.heroes.featured", "★ Featured")}</AppText>
              </View>
            ) : null}
            {h.isOwn && h.status !== "APPROVED" ? (
              <View style={{ borderRadius: radius.pill, backgroundColor: colors.surface }}>
                <HeroStatusPill status={h.status} />
              </View>
            ) : null}
          </View>
          <View style={{ position: "absolute", left: spacing.md, right: spacing.md, bottom: spacing.md, gap: spacing.xxs }}>
            <AppText style={{ fontSize: 22, lineHeight: 27, fontWeight: "700", color: colors.onHero }}>{h.heroName}</AppText>
            {h.town ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xxs }}>
                <Icon name="place" size={14} color={colors.onHeroMuted} />
                <AppText variant="caption" style={{ color: colors.onHeroMuted, fontWeight: "600" }}>
                  {h.town}
                </AppText>
              </View>
            ) : null}
          </View>
        </Cover>
        <View style={{ padding: spacing.md, gap: spacing.xs }}>
          <CategoryTag category={h.category} />
          {h.summary ? (
            <AppText numberOfLines={3} variant="body">
              {h.summary}
            </AppText>
          ) : null}
          {h.isOwn && h.status === "REJECTED" && h.rejectionReason ? (
            <AppText variant="caption" tone="danger">
              {t("mobile.heroes.rejectionReason", "Reason: {reason}", { reason: h.rejectionReason })}
            </AppText>
          ) : null}
        </View>
      </Pressable>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, paddingBottom: spacing.md }}>
        <AppText variant="caption" tone="muted" numberOfLines={1} style={{ flex: 1 }}>
          {h.isOwn
            ? t("mobile.heroes.yourNomination", "🙌 Your nomination")
            : h.nominatorName && !h.isAnonymous
              ? t("mobile.heroes.nominatedBy", "Nominated by {name}", { name: h.nominatorName })
              : t("mobile.heroes.nominatedByNeighbour", "Nominated by a neighbour")}
        </AppText>
        <HeartButton hero={h} />
      </View>
    </View>
  );
});

/** Compact highlight tile for the horizontal strip. */
export function HeroTile({ hero: h, onPress }: HeroCardProps) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const where = h.town ? t("mobile.heroes.nameInTown", "{name}, {town}", { name: h.heroName, town: h.town }) : h.heroName;
  const a = useArea("heroes");
  const c = useCategoryColor(h.category);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.heroes.tileA11y", "{where}. {category}. {hearts}", {
        where,
        category: h.category.name,
        hearts: t.plural("mobile.heroes.heartCount", h.heartCount, { one: "{count} heart", other: "{count} hearts" }),
      })}
      style={({ pressed }) => ({ width: 156, gap: spacing.xs, transform: [{ scale: pressed ? 0.97 : 1 }] })}
    >
      <Cover uri={h.photoUrl} emoji={h.category.emoji ?? a.emoji} palette={{ color: c, deep: a.deep }} aspectRatio={1} rounded={radius.lg} alt={h.photoAlt || h.heroName}>
        {h.isFeatured ? (
          <View style={{ position: "absolute", top: spacing.xs, left: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.surface }}>
            <AppText style={{ fontSize: 10, lineHeight: 13, fontWeight: "700", color: statusColors.gold }}>{t("mobile.heroes.featured", "★ Featured")}</AppText>
          </View>
        ) : null}
        <View style={{ position: "absolute", bottom: spacing.xs, right: spacing.xs, flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.glassOnMedia }}>
          <AppText style={{ fontSize: 11, lineHeight: 14 }}>❤️</AppText>
          <AppText style={{ fontSize: 11, lineHeight: 14, fontWeight: "700", color: colors.onHero }}>{t.number(h.heartCount)}</AppText>
        </View>
      </Cover>
      <AppText variant="label" numberOfLines={1}>
        {h.heroName}
      </AppText>
      <AppText variant="caption" tone="muted" numberOfLines={1}>
        {[h.category.emoji, h.town ?? h.category.name].filter(Boolean).join(" ")}
      </AppText>
    </Pressable>
  );
}
