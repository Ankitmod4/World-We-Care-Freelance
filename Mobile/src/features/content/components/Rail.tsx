/**
 * Horizontal preview rails (Discover + the discovery strips on the Home feed).
 *  - MiniCard: a 220-wide cover + title + meta card for one item.
 *  - Rail: section header with "See all", then a horizontal scroller of cards.
 *    With no children it shows `empty` as a hint, or renders nothing when
 *    `empty` is omitted (the Home feed hides empty strips).
 */
import { memo, type ReactNode } from "react";
import { Pressable, ScrollView, View, type StyleProp, type ViewStyle } from "react-native";
import { router, type Href } from "expo-router";
import { useT } from "@/lib/i18n";
import { areas, alpha, useArea, useTheme, type AreaName } from "@/theme";
import { AppText, SectionHeader } from "@/ui";
import { Cover } from "./Cover";

export const MINI_CARD_WIDTH = 220;

export interface MiniCardProps {
  title: string;
  meta: string;
  uri: string | null;
  emoji: string;
  area: AreaName;
  badge?: { top: string; bottom: string };
  onPress: () => void;
}

/** Horizontal preview card used by every rail. */
export const MiniCard = memo(function MiniCard({ title, meta, uri, emoji, area, badge, onPress }: MiniCardProps) {
  const { colors, spacing, radius } = useTheme();
  const a = areas[area];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${meta}`}
      style={({ pressed }) => ({ width: MINI_CARD_WIDTH, borderRadius: radius.xl - 2, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, overflow: "hidden", transform: [{ scale: pressed ? 0.98 : 1 }] })}
    >
      <Cover uri={uri} emoji={emoji} palette={a} aspectRatio={16 / 10} rounded={0}>
        {badge ? (
          <View style={{ position: "absolute", top: spacing.sm, left: spacing.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.xxs, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: "center" }}>
            <AppText variant="micro" style={{ color: a.strong }}>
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

/** Static placeholder the size of a MiniCard, shown while a rail's first page loads. */
export function MiniCardSkeleton() {
  const { colors, spacing, radius } = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: MINI_CARD_WIDTH, borderRadius: radius.xl - 2, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, overflow: "hidden" }}
    >
      <View style={{ aspectRatio: 16 / 10, backgroundColor: colors.surfaceHover }} />
      <View style={{ padding: spacing.md, gap: spacing.sm }}>
        <View style={{ height: 12, width: "85%", borderRadius: radius.sm, backgroundColor: colors.surfaceHover }} />
        <View style={{ height: 10, width: "55%", borderRadius: radius.sm, backgroundColor: colors.surfaceHover }} />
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
  actionLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function Rail({ title, area, href, children, empty, loading = false, actionLabel, style }: RailProps) {
  const { spacing, radius } = useTheme();
  const t = useT();
  const a = useArea(area);
  const has = children.length > 0;
  if (!has && !loading && empty === undefined) return null;
  return (
    <View style={[{ gap: spacing.sm }, style]}>
      <SectionHeader title={title} actionLabel={actionLabel ?? t("mobile.content.seeAll", "See all")} onAction={() => router.push(href)} color={a.text} />
      {has || loading ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md, paddingRight: spacing.md }}>
          {has ? children : [<MiniCardSkeleton key="s1" />, <MiniCardSkeleton key="s2" />]}
        </ScrollView>
      ) : (
        <View style={{ padding: spacing.md, borderRadius: radius.lg, backgroundColor: alpha(a.color, "12") }}>
          <AppText variant="caption" tone="muted">
            {empty}
          </AppText>
        </View>
      )}
    </View>
  );
}
