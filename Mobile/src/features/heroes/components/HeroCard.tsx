import { memo } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { safeHex } from "@/features/places";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { alpha, hitSlopFor, useArea, useStatusColors, useTheme } from "@/theme";
import { AppText, Button, Emoji, fallbackArt, Icon, StatusPill, useCardLook } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";
import { useHeroHeart } from "../hooks";

/** The category's colour as "#RRGGBB" (area colour when missing/invalid). Kept for older call sites. */
export function useCategoryColor(c: PM.TownHeroCategoryRef | { color: string | null }) {
  const a = useArea("heroes");
  return safeHex(c.color, a.color);
}

/** The hero's photo, or a steady scene picture when there is none. */
export const heroPhoto = (h: Pick<PM.TownHero, "id" | "photoUrl">): string | number => mediaUrl(h.photoUrl) ?? fallbackArt(h.id);

/** Category tag: gold icon + name on a glass pill. */
export function CategoryTag({ category }: { category: PM.TownHeroCategoryRef }) {
  const { colors, spacing, radius, gold, scheme } = useTheme();
  const dark = scheme === "dark";
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: spacing.xs + 1,
        paddingHorizontal: spacing.sm + 2,
        paddingVertical: 4,
        borderRadius: radius.pill,
        backgroundColor: dark ? "rgba(255,255,255,0.06)" : colors.surface,
        borderWidth: 1,
        borderColor: dark ? "rgba(255,255,255,0.1)" : colors.border,
      }}
    >
      {category.emoji ? (
        <Emoji size={13} color={gold}>
          {category.emoji}
        </Emoji>
      ) : null}
      <AppText style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: colors.text }}>{category.name}</AppText>
    </View>
  );
}

/** "Pending review" / "Not approved" badge for the nominator's own cards. */
export function HeroStatusPill({ status }: { status: PM.TownHeroStatus }) {
  const t = useT();
  const { fill } = useStatusColors();
  if (status === "PENDING") return <StatusPill emoji="⏳" label={t("mobile.heroes.pendingReview", "Pending review")} color={fill.warning} />;
  if (status === "REJECTED") return <StatusPill label={t("mobile.heroes.notApproved", "Not approved")} color={fill.danger} />;
  return null;
}

/** Small dark pill over a photo ("Featured", "Town hero · Kindness"). */
export function PhotoPill({ label, gold: isGold }: { label: string; gold?: boolean }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View style={{ alignSelf: "flex-start", paddingHorizontal: spacing.sm + 2, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: "rgba(20,16,40,0.66)" }}>
      <AppText style={{ fontSize: 12.5, lineHeight: 16, fontWeight: "700", color: isGold ? colors.accent : "#ffffff" }}>{label}</AppText>
    </View>
  );
}

/**
 * Hearts for a hero. Default: the gold-outline count pill from the cards
 * ("♥ 1,482"). `large`: the page's gold "Send a heart" button. Only APPROVED
 * heroes can be hearted; tapping again takes the heart back.
 */
export function HeartButton({ hero, large }: { hero: PM.TownHero; large?: boolean }) {
  const { colors, spacing, radius, gold, scheme, motion } = useTheme();
  const t = useT();
  const heart = useHeroHeart(hero);
  const can = hero.status === "APPROVED";
  const hearts = t.plural("mobile.heroes.heartCount", heart.count, { one: "{count} heart", other: "{count} hearts" });
  const a11y = can
    ? heart.on
      ? t("mobile.heroes.heartOnA11y", "You cheered for {name}. {hearts}", { name: hero.heroName, hearts })
      : t("mobile.heroes.heartOffA11y", "Cheer for {name}. {hearts}", { name: hero.heroName, hearts })
    : t("mobile.heroes.heartLockedA11y", "{hearts}. Hearts open once approved", { hearts });

  if (large) {
    return (
      <Button
        title={heart.on ? t("mobile.heroes.heartSent", "Heart sent") : t("mobile.heroes.sendAHeart", "Send a heart")}
        icon={heart.on ? "favorite" : "favorite-border"}
        variant={heart.on ? "tonal" : "primary"}
        disabled={!can || heart.pending}
        onPress={() => void heart.toggle()}
        accessibilityLabel={a11y}
        accessibilityState={{ selected: heart.on, disabled: !can || heart.pending }}
      />
    );
  }

  const dark = scheme === "dark";
  return (
    <Pressable
      onPress={() => void heart.toggle()}
      disabled={!can || heart.pending}
      accessibilityRole="button"
      accessibilityState={{ selected: heart.on, disabled: !can || heart.pending }}
      accessibilityLabel={a11y}
      hitSlop={hitSlopFor(34)}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xs + 2,
        minHeight: 34,
        paddingHorizontal: spacing.md + 2,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: alpha(colors.accent, heart.on ? "cc" : dark ? "88" : "aa"),
        backgroundColor: heart.on ? alpha(colors.accent, dark ? "26" : "22") : dark ? "rgba(240,203,130,0.08)" : alpha(colors.accent, "14"),
        opacity: can ? 1 : 0.6,
        transform: [{ scale: pressed ? motion.pressScale.pill : 1 }],
      })}
    >
      <Icon name={heart.on || hero.heartCount > 0 ? "favorite" : "favorite-border"} size={15} color={gold} />
      <AppText style={{ fontSize: 14.5, lineHeight: 18, fontWeight: "500", color: gold, fontVariant: ["tabular-nums"] }}>{t.number(heart.count)}</AppText>
    </Pressable>
  );
}

export interface HeroCardProps {
  hero: PM.TownHero;
  onPress: () => void;
}

/** Wall card from the design: glass card, photo inset, name, "what they do · town", heart pill. */
export const HeroCard = memo(function HeroCard({ hero: h, onPress }: HeroCardProps) {
  const { colors, spacing, radius, scheme } = useTheme();
  const card = useCardLook();
  const t = useT();
  const where = h.town ? t("mobile.heroes.nameInTown", "{name}, {town}", { name: h.heroName, town: h.town }) : h.heroName;
  // Separate whole sentences, joined like before: "Name, Town. Category. Featured. Your nomination, pending review. Read their story"
  const cardA11y = [
    t("mobile.heroes.cardWhatA11y", "{where}. {category}.", { where, category: h.category.name }),
    h.summary ? `${h.summary.replace(/\.\s*$/, "")}.` : null,
    h.isFeatured ? t("mobile.heroes.featuredA11y", "Featured.") : null,
    h.status === "PENDING" ? t("mobile.heroes.ownPendingA11y", "Your nomination, pending review.") : null,
    h.status === "REJECTED" ? t("mobile.heroes.ownRejectedA11y", "Your nomination, not approved.") : null,
    t("mobile.heroes.readStoryA11y", "Read their story"),
  ]
    .filter(Boolean)
    .join(" ");
  const line = [h.summary?.trim() || h.category.name, h.town].filter(Boolean).join(" · ");

  return (
    <View style={{ ...card, padding: spacing.md + 2, gap: spacing.md + 2 }}>
      {/* The photo opens the story too; the text below carries the spoken label. */}
      <Pressable onPress={onPress} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden tabIndex={-1}>
        {({ pressed }) => (
          <View style={{ aspectRatio: 588 / 220, minHeight: 104, maxHeight: 260, borderRadius: radius.lg, overflow: "hidden", backgroundColor: scheme === "dark" ? "#1c1838" : colors.surfaceMuted, opacity: pressed ? 0.9 : 1 }}>
            <Image source={heroPhoto(h)} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={150} />
            {h.isFeatured || (h.isOwn && h.status !== "APPROVED") ? (
              <View style={{ position: "absolute", top: spacing.sm, left: spacing.sm, right: spacing.sm, flexDirection: "row", gap: spacing.xs, flexWrap: "wrap" }}>
                {h.isFeatured ? <PhotoPill label={t("mobile.heroes.featured", "Featured")} gold /> : null}
                {h.isOwn && h.status !== "APPROVED" ? (
                  <View style={{ borderRadius: radius.pill, backgroundColor: colors.surface }}>
                    <HeroStatusPill status={h.status} />
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        )}
      </Pressable>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={cardA11y} style={({ pressed }) => ({ flex: 1, gap: 2, opacity: pressed ? 0.75 : 1 })}>
          <AppText style={{ fontSize: 17, lineHeight: 22, fontWeight: "700", color: colors.text }}>{h.heroName}</AppText>
          <AppText variant="caption" tone="muted" style={{ fontSize: 13.5 }}>
            {line}
          </AppText>
          {h.isOwn && h.status === "REJECTED" && h.rejectionReason ? (
            <AppText variant="caption" tone="danger">
              {t("mobile.heroes.rejectionReason", "Reason: {reason}", { reason: h.rejectionReason })}
            </AppText>
          ) : null}
        </Pressable>
        <HeartButton hero={h} />
      </View>
    </View>
  );
});

/** Compact highlight tile for a horizontal strip (Home / Discover rails). */
export function HeroTile({ hero: h, onPress }: HeroCardProps) {
  const { colors, spacing, radius, motion } = useTheme();
  const t = useT();
  const where = h.town ? t("mobile.heroes.nameInTown", "{name}, {town}", { name: h.heroName, town: h.town }) : h.heroName;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.heroes.tileA11y", "{where}. {category}. {hearts}", {
        where,
        category: h.category.name,
        hearts: t.plural("mobile.heroes.heartCount", h.heartCount, { one: "{count} heart", other: "{count} hearts" }),
      })}
      style={({ pressed }) => ({ width: 156, gap: spacing.xs, transform: [{ scale: pressed ? motion.pressScale.card : 1 }] })}
    >
      <View style={{ aspectRatio: 1, borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.surfaceMuted }}>
        <Image source={heroPhoto(h)} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={150} />
        {h.isFeatured ? (
          <View style={{ position: "absolute", top: spacing.xs + 2, left: spacing.xs + 2 }}>
            <PhotoPill label={t("mobile.heroes.featured", "Featured")} gold />
          </View>
        ) : null}
        <View style={{ position: "absolute", bottom: spacing.xs + 2, right: spacing.xs + 2, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: "rgba(20,16,40,0.66)" }}>
          <Icon name="favorite" size={12} color={colors.accent} />
          <AppText style={{ fontSize: 12, lineHeight: 15, fontWeight: "600", color: "#ffffff" }}>{t.number(h.heartCount)}</AppText>
        </View>
      </View>
      <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "700", color: colors.text }}>{h.heroName}</AppText>
      <AppText variant="caption" tone="muted">
        {h.town ?? h.category.name}
      </AppText>
    </Pressable>
  );
}
