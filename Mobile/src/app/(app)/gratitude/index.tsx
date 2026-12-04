/**
 * Gratitude wall (feed.md → Gratitude → List wall). APPROVED entries plus the
 * viewer's own at any status, newest first, 20 per cursor page, optional
 * category (slug) filter. Tabs come from GET /api/public/gratitude-categories.
 */
import { useCallback, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useQueryClient } from "@tanstack/react-query";
import { SupportCard } from "@/features/chat/components/SupportCard";
import { CategoryFilter } from "@/features/content";
import { GratitudeCard } from "@/features/feed/components/GratitudeCard";
import { feedKeys, useGratitude, useGratitudeTiles } from "@/features/feed/hooks/use-feed";
import { useT } from "@/lib/i18n";
import { useArea, useTheme, useTileLook } from "@/theme";
import { AppText, Button, Emoji, EmptyState, ErrorView, Icon, LoadingMore, LoadingView, PageList } from "@/ui";
import type { Feed as F } from "@/types/api-types";

const openComposer = () => router.push("/gratitude/new");

function ComposerPrompt() {
  const { spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("gratitude");
  const look = useTileLook(a.color, [a.strong, a.second]);
  return (
    <Pressable
      onPress={openComposer}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.gratitude.promptA11y", "Share something you're grateful for")}
      style={({ pressed }) => ({ borderRadius: radius.xl, overflow: "hidden", transform: [{ scale: pressed ? 0.985 : 1 }] })}
    >
      <LinearGradient colors={look.fill} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: spacing.lg, gap: spacing.sm }}>
        <Emoji size="xl" color={look.icon} style={{ position: "absolute", right: spacing.md, bottom: spacing.md, opacity: 0.35 }}>
          🌻
        </Emoji>
        <AppText variant="heading" style={{ color: look.title, fontWeight: "700" }}>
          {t("mobile.gratitude.promptTitle", "What are you grateful for today?")}
        </AppText>
        <AppText style={{ color: look.body }}>{t("mobile.gratitude.promptHint", "A small win, a kind person, a quiet moment — it all counts.")}</AppText>
        <View style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: spacing.xs, minHeight: 44, paddingHorizontal: spacing.md, borderRadius: radius.pill, backgroundColor: look.disc }}>
          <Icon name="edit" size={18} color={look.icon} />
          <AppText variant="label" style={{ color: look.title, fontWeight: "700" }}>
            {t("mobile.gratitude.shareYours", "Share yours")}
          </AppText>
        </View>
      </LinearGradient>
    </Pressable>
  );
}

export default function GratitudeWallScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("gratitude");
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
      color={a.color}
      actionLabel={t("mobile.gratitude.showEverything", "Show everything")}
      onAction={() => setCategory("")}
    />
  ) : (
    <EmptyState
      emoji="🌱"
      title={t("mobile.gratitude.emptyTitle", "The wall is waiting for its first note")}
      message={t("mobile.gratitude.emptyMessage", "Share one thing that made today a little better.")}
      color={a.color}
      actionLabel={t("mobile.gratitude.shareGratitude", "Share gratitude")}
      onAction={openComposer}
    />
  );

  return (
    <PageList
      area="gratitude"
      title={t("mobile.gratitude.title", "Gratitude wall")}
      subtitle={t("mobile.gratitude.subtitle", "Little thank-yous from the community.")}
      action={{ label: t("mobile.gratitude.share", "Share"), icon: "add", onPress: openComposer }}
      controls={<CategoryFilter options={options} value={category} onChange={setCategory} />}
      intro={
        <View style={{ gap: spacing.md }}>
          <ComposerPrompt />
          <SupportCard />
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
          <Button title={t("mobile.gratitude.loadMoreRetry", "Couldn't load more · Try again")} icon="refresh" variant="ghost" size="sm" color={a.text} onPress={() => void list.fetchNextPage()} />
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
