/**
 * Horizontal preview rails (Discover + the discovery strips on the Home feed).
 *  - MiniCard: a 220-wide cover + title + meta card for one item.
 *  - Rail: section header with "See all", then a horizontal scroller of cards.
 *    With no children it shows `empty` as a hint (or a retry hint when the
 *    query failed), or renders nothing when `empty` is omitted (the Home feed
 *    hides empty strips). The scroller bleeds to the screen edge.
 */
import { memo, type ReactNode } from "react";
import { Pressable, ScrollView, View, type StyleProp, type ViewStyle } from "react-native";
import { router, type Href } from "expo-router";
import { useT } from "@/lib/i18n";
import { useArea, useTheme, useTintedFill, type AreaName } from "@/theme";
import { AppText, SectionHeader, Skeleton, useCardLook, usePageGutter } from "@/ui";
import { Cover } from "./Cover";

export const MINI_CARD_WIDTH = 220;

export interface MiniCardProps {
  title: string;
  meta: string;
  uri: string | null;
  emoji: string;
  area: AreaName;
  badge?: { top: string; bottom: string };
  /** Glass pill with a red dot ("Now") for something happening right now; replaces `badge`. */
  now?: string;
  onPress: () => void;
}

/** Horizontal preview card used by every rail. */
export const MiniCard = memo(function MiniCard({ title, meta, uri, emoji, area, badge, now, onPress }: MiniCardProps) {
  const { colors, spacing, radius, motion } = useTheme();
  const a = useArea(area);
  const look = useCardLook();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${meta}`}
      style={({ pressed }) => ({ ...look, width: MINI_CARD_WIDTH, overflow: "hidden", transform: [{ scale: pressed ? motion.pressScale.card : 1 }] })}
    >
      <Cover uri={uri} emoji={emoji} palette={a} aspectRatio={16 / 10} rounded={0} thumb fallback={title}>
        {now ? (
          <View style={{ position: "absolute", top: spacing.sm, left: spacing.sm, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: spacing.sm + 2, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: "rgba(20,18,30,0.6)" }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: "#E5344F" }} />
            <AppText style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", letterSpacing: 0.4, color: "#ffffff" }}>{now}</AppText>
          </View>
        ) : badge ? (
          <View style={{ position: "absolute", top: spacing.sm, left: spacing.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.xxs, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: "center" }}>
            <AppText variant="micro" style={{ color: a.text }}>
              {badge.top}
            </AppText>
            <AppText variant="cardTitle">{badge.bottom}</AppText>
          </View>
        ) : null}
      </Cover>
      <View style={{ padding: spacing.md, gap: spacing.xxs }}>
        <AppText variant="label" numberOfLines={2}>
          {title}
        </AppText>
        <AppText variant="caption" tone="muted" numberOfLines={1}>
          {meta}
        </AppText>
      </View>
    </Pressable>
  );
});

/** Placeholder the size of a MiniCard, shown while a rail's first page loads. */
export function MiniCardSkeleton() {
  const { spacing } = useTheme();
  const look = useCardLook();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ ...look, width: MINI_CARD_WIDTH, overflow: "hidden" }}
    >
      <Skeleton height={Math.round(MINI_CARD_WIDTH / (16 / 10))} rounded={0} />
      <View style={{ padding: spacing.md, gap: spacing.sm }}>
        <Skeleton width="85%" height={12} />
        <Skeleton width="55%" height={10} />
      </View>
    </View>
  );
}

export interface RailProps {
  title: string;
  area: AreaName;
  href: Href;
  children: ReactNode[];
  /** Hint shown when there are no items. Omit to render nothing instead. */
  empty?: string;
  /** First load in flight: show placeholder cards instead of the empty hint. */
  loading?: boolean;
  /** The query failed: show a retry hint instead of the empty hint (hidden when `empty` is omitted). */
  error?: boolean;
  onRetry?: () => void;
  actionLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function Rail({ title, area, href, children, empty, loading = false, error = false, onRetry, actionLabel, style }: RailProps) {
  const { spacing, radius } = useTheme();
  const tintedFill = useTintedFill();
  const t = useT();
  const a = useArea(area);
  const gutter = usePageGutter();
  const has = children.length > 0;
  if (!has && !loading && empty === undefined) return null;
  const failed = error && !has && !loading;
  return (
    <View style={[{ gap: spacing.sm }, style]}>
      <SectionHeader title={title} actionLabel={actionLabel ?? t("mobile.content.seeAll", "See all")} onAction={() => router.push(href)} color={a.text} />
      {has || loading ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -gutter }}
          contentContainerStyle={{ gap: spacing.md, paddingHorizontal: gutter }}
        >
          {has ? children : [<MiniCardSkeleton key="s1" />, <MiniCardSkeleton key="s2" />]}
        </ScrollView>
      ) : failed ? (
        <Pressable
          onPress={onRetry}
          disabled={!onRetry}
          accessibilityRole={onRetry ? "button" : undefined}
          style={{ minHeight: 44, justifyContent: "center", padding: spacing.md, borderRadius: radius.lg, backgroundColor: tintedFill(a.color, "12") }}
        >
          <AppText variant="caption" tone="muted">
            {onRetry ? t("mobile.content.railErrorRetry", "Couldn't load this right now. Tap to try again.") : t("mobile.content.railError", "Couldn't load this right now.")}
          </AppText>
        </Pressable>
      ) : (
        <View style={{ padding: spacing.md, borderRadius: radius.lg, backgroundColor: tintedFill(a.color, "12") }}>
          <AppText variant="caption" tone="muted">
            {empty}
          </AppText>
        </View>
      )}
    </View>
  );
}
