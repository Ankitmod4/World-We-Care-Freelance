/**
 * Live (design): category chips; with no chip picked, a row per category
 * (its busiest few, sideways, "See all" picks its chip); with one picked,
 * LIVE NOW as two-up photo cards. Also the
 * member's own stream ("Your stream", open the studio), the server's reason
 * when going live isn't open, and the "No one is live right now" card.
 * PUBLIC + LIVE streams come from GET /api/user/live (refreshed every 30 s).
 */
import { useMemo, useState } from "react";
import { Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { CategoryChips } from "@/features/content/components/Cover";
import { LiveCard, useLiveBrowse, useLiveSections, useMyStreams } from "@/features/live";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, Icon, IconButton, IconTile, LoadingView, PageList, SectionHeader, useCardLook, usePageGutter } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";

/** "Your stream" card, laid out like the design's COMING UP card. */
function YourStream({ stream }: { stream: L.LiveStreamCard }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const live = stream.status === "LIVE";
  return (
    <View style={{ ...card, flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.md, padding: spacing.md + 2 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, flexGrow: 1, flexShrink: 1, flexBasis: 170 }}>
        <IconTile icon={live ? "sensors" : "videocam"} size={46} />
        <View style={{ flex: 1 }}>
          <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700" }}>{stream.title}</AppText>
          <AppText variant="caption" tone="muted">
            {live ? t("mobile.live.youreLiveNow", "You're live right now") : t("mobile.live.streamReady", "Your stream is ready")}
          </AppText>
        </View>
      </View>
      <Button
        title={t("mobile.live.openStudio", "Open studio")}
        size="sm"
        variant="secondary"
        onPress={() => router.push(`/live/studio/${stream.slug}`)}
        accessibilityLabel={t("mobile.live.openStudioFor", "Open the studio for {title}", { title: stream.title })}
      />
    </View>
  );
}

type Row = L.LiveStreamCard | L.LiveSection;
const isSection = (r: Row): r is L.LiveSection => "total" in r;

/**
 * One category's row on "Everything": its name and how many are live,
 * "See all" (picks its chip), then its busiest few side by side. The
 * row bleeds to the screen edge so a clipped card says there's more.
 */
function SectionRail({ section, category, cardWidth, onSeeAll }: { section: L.LiveSection; category?: L.LiveCategory; cardWidth: number; onSeeAll: (slug: string) => void }) {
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

export default function LiveHomeScreen() {
  const { colors, spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const { width } = useWindowDimensions();
  const gutter = usePageGutter();
  const params = useLocalSearchParams<{ category?: string }>();
  const [category, setCategory] = useState(typeof params.category === "string" ? params.category.toLowerCase() : "");
  // "Everything" is a row per category; a picked chip is one grid.
  const flat = useLiveBrowse(category, !!category);
  const grouped = useLiveSections(!category);
  const q = category ? flat : grouped;
  const mine = useMyStreams();

  const inner = Math.min(width, 720 + gutter * 2) - gutter * 2;
  const cols = inner >= 640 ? 3 : 2;
  const streams = category ? (q.data?.streams ?? []) : [];
  const sections = category ? [] : (q.data?.sections ?? []);
  const rows: Row[] = category ? streams : sections;
  // Wide enough to read, narrow enough that the next card peeks in.
  const railCard = Math.round(Math.min(240, Math.max(168, inner * 0.58)));
  const blocked = q.data?.blockedReason ?? null;
  const canGoLive = !!q.data && !blocked;
  const active = (mine.data?.streams ?? []).find((s) => s.status === "LIVE") ?? (mine.data?.streams ?? []).find((s) => s.status === "IDLE");

  const chips = useMemo(() => (q.data?.categories ?? []).map((c) => ({ slug: c.slug, name: c.name })), [q.data?.categories]);
  const goLive = () => router.push("/live/new");

  return (
    <PageList
      key={category ? `cols-${cols}` : "rows"}
      area="live"
      title={t("mobile.live.title", "Live")}
      action={canGoLive ? { label: t("mobile.live.goLive", "Go live"), icon: "add", onPress: goLive } : undefined}
      right={<IconButton icon="video-library" label={t("mobile.live.myStreams", "My streams")} tone="glass" onPress={() => router.push("/live/mine")} />}
      controls={chips.length ? <CategoryChips options={chips} value={category} onChange={setCategory} accessibilityLabel={t("mobile.live.categories", "Live categories")} /> : undefined}
      intro={
        <View style={{ gap: spacing.lg }}>
          {active ? (
            <View style={{ gap: spacing.md - 2 }}>
              <SectionHeader title={t("mobile.live.yourStream", "Your stream")} />
              <YourStream stream={active} />
            </View>
          ) : null}
          {blocked && !(active && /already broadcasting/i.test(blocked)) ? (
            <View accessibilityRole="text" style={{ ...card, flexDirection: "row", gap: spacing.sm + 2, alignItems: "flex-start", padding: spacing.md + 2 }}>
              <Icon name="info-outline" size={18} color={gold} />
              <AppText variant="caption" style={{ flex: 1, color: colors.text, fontSize: 14, lineHeight: 20 }}>
                <AppText variant="caption" style={{ fontWeight: "700", color: colors.text, fontSize: 14, lineHeight: 20 }}>
                  {t("mobile.live.goingLiveLabel", "Going live:")}{" "}
                </AppText>
                {t.server(blocked)}
              </AppText>
            </View>
          ) : null}
          {streams.length ? <View style={{ marginBottom: -spacing.sm }}><SectionHeader title={t("mobile.live.liveNow", "Live now")} /></View> : null}
        </View>
      }
      data={rows}
      numColumns={category ? cols : 1}
      columnWrapperStyle={category ? { gap: spacing.md - 2 } : undefined}
      keyExtractor={(r) => (isSection(r) ? `section-${r.categoryId ?? "other"}` : r.id)}
      renderItem={({ item }) =>
        isSection(item) ? (
          <SectionRail
            section={item}
            category={(q.data?.categories ?? []).find((c) => c.id === item.categoryId)}
            cardWidth={railCard}
            onSeeAll={setCategory}
          />
        ) : (
          <View style={{ flex: 1 / cols, maxWidth: `${100 / cols}%` }}>
            <LiveCard stream={item} onPress={() => router.push(`/live/${item.slug}`)} />
          </View>
        )
      }
      ItemSeparatorComponent={() => <View style={{ height: category ? spacing.lg : spacing.xl }} />}
      ListEmptyComponent={
        q.isPending ? (
          <LoadingView />
        ) : q.isError ? (
          <ErrorView error={q.error} onRetry={() => void q.refetch()} />
        ) : q.data?.unknownCategory ? (
          <EmptyState emoji="🧭" title={t("mobile.live.categoryUnavailable", "That category isn't available")} message={t("mobile.live.categoryUnavailableHint", "It may have been retired. Have a look at everything that's live instead.")} actionLabel={t("mobile.live.clearFilter", "Clear filter")} onAction={() => setCategory("")} />
        ) : category ? (
          <EmptyState emoji="🎥" title={t("mobile.live.emptyCategory", "Nobody's live in this category")} message={t("mobile.live.emptyCategoryHint", "Streams appear here the moment someone goes live.")} actionLabel={t("mobile.live.clearFilter", "Clear filter")} onAction={() => setCategory("")} />
        ) : (
          <EmptyState
            emoji="🎥"
            title={t("mobile.live.emptyTitleDesign", "No one is live right now")}
            message={
              canGoLive
                ? t("mobile.live.emptyCanGoLiveDesign", "Start a stream of your own. Someone may need exactly what you have to say.")
                : t("mobile.live.emptyPullToRefresh", "Streams appear here the moment someone goes live. Pull down to refresh.")
            }
            actionLabel={canGoLive ? t("mobile.live.goLive", "Go live") : undefined}
            onAction={canGoLive ? goLive : undefined}
          />
        )
      }
      ListFooterComponent={
        rows.length ? (
          <View style={{ paddingTop: spacing.xl, alignItems: "center" }}>
            <Button title={t("mobile.live.myStreams", "My streams")} variant="ghost" icon="video-library" onPress={() => router.push("/live/mine")} />
          </View>
        ) : undefined
      }
      refreshing={q.isRefetching && !q.isPending}
      onRefresh={() => {
        void q.refetch();
        void mine.refetch();
      }}
    />
  );
}
