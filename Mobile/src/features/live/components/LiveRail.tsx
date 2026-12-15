/**
 * A live category's row: its name and how many are live, "See all", then
 * its busiest few side by side (and a "See all N" tile when there are
 * more). Used by the Live screen's "Everything" view and by the Cavalry
 * Rescue and First Responders screens.
 */
import { Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Icon, SectionHeader, usePageGutter } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";
import { LiveCard } from "./LiveCard";

export function LiveRail({ section, category, cardWidth, onSeeAll }: { section: L.LiveSection; category?: L.LiveCategory; cardWidth: number; onSeeAll: (slug: string) => void }) {
  const { colors, spacing, gold, radius } = useTheme();
  const t = useT();
  const gutter = usePageGutter();
  const gap = spacing.md - 2;
  const more = !!category && section.total > section.streams.length;
  const name = category?.name ?? t("mobile.live.otherStreams", "More live now");
  return (
    <View style={{ gap: spacing.md - 2 }}>
      <SectionHeader
        title={`${name} · ${t("mobile.live.nLive", "{n} live", { n: t.number(section.total) })}`}
        actionLabel={category ? t("mobile.live.seeAll", "See all") : undefined}
        onAction={category ? () => onSeeAll(category.slug) : undefined}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={cardWidth + gap}
        snapToAlignment="start"
        style={{ marginHorizontal: -gutter }}
        contentContainerStyle={{ gap, paddingHorizontal: gutter }}
      >
        {section.streams.map((s) => (
          <View key={s.id} style={{ width: cardWidth }}>
            <LiveCard stream={s} hideCategory={!!category} onPress={() => router.push(`/live/${s.slug}`)} />
          </View>
        ))}
        {more && category ? (
          <Pressable
            onPress={() => onSeeAll(category.slug)}
            accessibilityRole="button"
            accessibilityLabel={t("mobile.live.seeAllIn", "See all {n} live in {name}", { n: section.total, name: category.name })}
            style={({ pressed }) => ({
              width: Math.round(cardWidth * 0.62),
              aspectRatio: 0.62 * 1.2,
              borderRadius: 18,
              borderWidth: 1.5,
              borderStyle: "dashed",
              borderColor: colors.border,
              alignItems: "center",
              justifyContent: "center",
              gap: spacing.sm,
              padding: spacing.md,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <View style={{ width: 40, height: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: gold }}>
              <Icon name="chevron-right" size={20} color={gold} />
            </View>
            <AppText style={{ color: gold, fontWeight: "700", fontSize: 14, lineHeight: 19, textAlign: "center" }}>
              {t("mobile.live.seeAllN", "See all {n}", { n: t.number(section.total) })}
            </AppText>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}
