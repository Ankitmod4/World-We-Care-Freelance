/**
 * Gratitude wall (feed.md → Gratitude → List wall). APPROVED entries plus the
 * viewer's own at any status, newest first, 20 per cursor page, optional
 * category (slug) filter. Tabs come from GET /api/public/gratitude-categories.
 */
import { useCallback, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { SupportCard } from "@/features/chat/components/SupportCard";
import { GratitudeCard } from "@/features/feed/components/GratitudeCard";
import { feedKeys, useGratitude, useGratitudeTiles } from "@/features/feed/hooks/use-feed";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Chip, EmptyState, ErrorView, LoadingMore, LoadingView, PageList, usePageGutter } from "@/ui";
import type { Feed as F } from "@/types/api-types";

const openComposer = () => router.push("/gratitude/new");

/** "All" + one chip per category with something in it; scrolls sideways like the design. */
function CategoryChips({ options, value, onChange }: { options: { slug: string; name: string }[]; value: string; onChange: (slug: string) => void }) {
  const { spacing } = useTheme();
  const gutter = usePageGutter();
  const t = useT();
  if (!options.length) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -gutter }}
      contentContainerStyle={{ paddingHorizontal: gutter, gap: spacing.sm + 2 }}
      accessibilityRole="tablist"
      accessibilityLabel={t("mobile.gratitude.categoriesA11y", "Categories")}
    >
      <Chip label={t("mobile.gratitude.all", "All")} active={!value} onPress={() => onChange("")} />
      {options.map((c) => (
        <Chip key={c.slug} label={c.name} active={value === c.slug} onPress={() => onChange(value === c.slug ? "" : c.slug)} />
      ))}
    </ScrollView>
  );
}

export default function GratitudeWallScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const qc = useQueryClient();
  // Opened from a website category link (/<area>/category/<slug>) → preselect it.
  const { category: linkedCategory } = useLocalSearchParams<{ category?: string }>();
  const [category, setCategory] = useState(linkedCategory ?? "");
  const tiles = useGratitudeTiles();
  const list = useGratitude(category);

  // Design.md §6: hide chips with nothing in them (keep the selected one).
  const options = useMemo(
    () => (tiles.data ?? []).filter((c) => c.count > 0 || c.slug === category).map((c) => ({ slug: c.slug, name: c.name, emoji: c.emoji, count: c.count })),
    [tiles.data, category],
  );
  const current: F.FeedGratitudeCategoryTile | undefined = tiles.data?.find((c) => c.slug === category);
  const total = (tiles.data ?? []).reduce((n, c) => n + c.count, 0);

  const open = useCallback(
    (item: F.FeedGratitudeItem) => {
      // Seed the detail so it opens instantly; it refetches in the background.
      qc.setQueryData(feedKeys.gratitude.entry(item.id), item);
      router.push({ pathname: "/gratitude/[id]", params: { id: item.id } });
    },
    [qc],
  );

  const empty = list.isPending ? (
    <LoadingView />
  ) : list.isError ? (
    <ErrorView error={list.error} onRetry={() => void list.refetch()} />
  ) : category ? (
    <EmptyState
      emoji={current?.emoji ?? "🔍"}
      title={current?.name ? t("mobile.gratitude.emptyCategory", "Nothing in {name} yet", { name: current.name }) : t("mobile.gratitude.emptyThisCategory", "Nothing in this category yet")}
      message={t("mobile.gratitude.emptyCategoryHint", "Be the first to share something here.")}
      actionLabel={t("mobile.gratitude.showEverything", "Show everything")}
      onAction={() => setCategory("")}
    />
  ) : (
    <EmptyState
      emoji="🌱"
      title={t("mobile.gratitude.emptyTitle", "The wall is waiting for its first note")}
      message={t("mobile.gratitude.emptyMessage", "Share one thing that made today a little better.")}
      actionLabel={t("mobile.gratitude.shareGratitude", "Share gratitude")}
      onAction={openComposer}
    />
  );

  return (
    <PageList
      area="gratitude"
      title={t("mobile.gratitude.title", "Gratitude wall")}
      action={{ label: t("mobile.gratitude.share", "Share"), icon: "add", onPress: openComposer }}
      controls={
        <View style={{ gap: spacing.lg - 2, marginTop: -spacing.sm }}>
          <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19 }}>
            {total
              ? t.plural("mobile.gratitude.subtitleCount", total, { one: "What made today a little better? · {count} shared", other: "What made today a little better? · {count} shared" })
              : t("mobile.gratitude.subtitleQuestion", "What made today a little better?")}
          </AppText>
          <CategoryChips options={options} value={category} onChange={setCategory} />
        </View>
      }
      data={list.items}
      keyExtractor={(g) => g.id}
      renderItem={({ item }) => <GratitudeCard item={item} onPress={() => open(item)} />}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      ListEmptyComponent={empty}
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (list.hasNextPage && !list.isFetchingNextPage && !list.isFetchNextPageError) void list.fetchNextPage();
      }}
      ListFooterComponent={
        list.isFetchingNextPage ? (
          <LoadingMore />
        ) : list.isFetchNextPageError ? (
          <Button title={t("mobile.gratitude.loadMoreRetry", "Couldn't load more · Try again")} icon="refresh" variant="ghost" size="sm" onPress={() => void list.fetchNextPage()} />
        ) : list.items.length && !list.hasNextPage ? (
          <View style={{ paddingTop: spacing.lg }}>
            <SupportCard />
          </View>
        ) : undefined
      }
      refreshing={list.isRefetching && !list.isFetchingNextPage}
      onRefresh={() => {
        void list.refetch();
        void tiles.refetch();
      }}
    />
  );
}
