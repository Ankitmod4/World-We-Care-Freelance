/**
 * The Confession Wall: live confessions plus your own at any status, 20 per
 * cursor page. Search (q), sort (new / top / most discussed), "Mine", and
 * category chips from GET /api/public/confession-categories.
 * `wall.canPost` false → no Write button, and a calm note instead.
 */
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { SupportCard } from "@/features/chat/components/SupportCard";
import { ConfessionCard, SORTS, WallClosedNotice, confessionKeys, useConfessionCategories, useConfessions } from "@/features/confessions";
import { useDebounced } from "@/features/places";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Chip, EmptyState, ErrorView, IconButton, LoadingMore, PageList, SearchField, SkeletonCard, usePageGutter } from "@/ui";
import type { Confessions as Cf } from "@/types/api-types";

const openComposer = () => router.push("/confessions/new");

/** One sideways-scrolling row of chips. */
function ChipRow({ label, children }: { label: string; children: ReactNode }) {
  const { spacing } = useTheme();
  const gutter = usePageGutter();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -gutter }}
      contentContainerStyle={{ paddingHorizontal: gutter, gap: spacing.sm, alignItems: "center", paddingVertical: spacing.xxs }}
      accessibilityRole="tablist"
      accessibilityLabel={label}
    >
      {children}
    </ScrollView>
  );
}

export default function ConfessionWallScreen() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const qc = useQueryClient();
  // Opened from a website category link (/confessions/category/<slug>) → preselect it.
  const { category: linkedCategory } = useLocalSearchParams<{ category?: string }>();
  const [category, setCategory] = useState(linkedCategory ?? "");
  const [sort, setSort] = useState<Cf.Sort>("new");
  const [mine, setMine] = useState(false);
  const [search, setSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const q = useDebounced(search.trim(), 300);

  const cats = useConfessionCategories();
  const list = useConfessions({ category, q, sort, mine });
  const canPost = list.wall?.canPost !== false;
  const filtered = !!(category || q || mine);

  // Hide chips with nothing in them (keep the selected one), like the gratitude wall.
  const options = useMemo(() => (cats.data ?? []).filter((c) => c.count > 0 || c.slug === category), [cats.data, category]);
  const current = cats.data?.find((c) => c.slug === category);

  const clear = () => {
    setCategory("");
    setSearch("");
    setMine(false);
  };

  const open = useCallback(
    (item: Cf.Item) => {
      // Seed the detail so it opens instantly; it refetches in the background.
      qc.setQueryData(confessionKeys.item(item.id), item);
      router.push({ pathname: "/confessions/[id]", params: { id: item.id } });
    },
    [qc],
  );

  const controls = searching ? (
    <SearchField
      value={search}
      onChangeText={setSearch}
      label={t("mobile.confess.searchLabel", "Search confessions")}
      placeholder={t("mobile.confess.searchPlaceholder", "Search what people said")}
      returnKeyType="search"
      autoFocus={!search}
      maxLength={100}
    />
  ) : undefined;

  const intro = (
    <View style={{ gap: spacing.md, marginTop: searching ? 0 : -spacing.xs }}>
      <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19 }}>
        {t("mobile.confess.subtitle", "Say what you can't say anywhere else. Anonymous unless you choose otherwise.")}
      </AppText>
      {canPost ? null : <WallClosedNotice />}
      <ChipRow label={t("mobile.confess.sortA11y", "Sort and filter")}>
        {SORTS.map((s) => (
          <Chip key={s.value} label={t.msg(s.label)} active={sort === s.value} onPress={() => setSort(s.value)} />
        ))}
        <View style={{ width: 1, height: 22, marginHorizontal: spacing.xs, backgroundColor: colors.border }} />
        <Chip label={t("mobile.confess.mine", "Mine")} active={mine} onPress={() => setMine((m) => !m)} />
      </ChipRow>
      {options.length ? (
        <ChipRow label={t("mobile.confess.categoriesA11y", "Categories")}>
          <Chip label={t("mobile.confess.all", "All")} active={!category} onPress={() => setCategory("")} />
          {options.map((c) => (
            <Chip key={c.slug} label={c.name} emoji={c.emoji ?? undefined} active={c.slug === category} onPress={() => setCategory(c.slug === category ? "" : c.slug)} />
          ))}
        </ChipRow>
      ) : null}
      {filtered ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
            {q ? t("mobile.confess.resultsFor", "Results for “{q}”", { q }) : mine ? t("mobile.confess.showingMine", "Only yours, at every status") : t("mobile.confess.results", "Results")}
          </AppText>
          <Button title={t("mobile.confess.clear", "Clear")} icon="close" variant="ghost" size="sm" onPress={clear} accessibilityLabel={t("mobile.confess.clearFilters", "Clear filters")} />
        </View>
      ) : null}
    </View>
  );

  const empty = list.isPending ? (
    <View style={{ gap: spacing.md }}>
      <SkeletonCard />
      <SkeletonCard />
    </View>
  ) : list.isError ? (
    <ErrorView error={list.error} onRetry={() => void list.refetch()} />
  ) : mine && !q && !category ? (
    <EmptyState
      emoji="💭"
      title={t("mobile.confess.emptyMineTitle", "You haven't posted a confession yet")}
      message={t("mobile.confess.emptyMineMessage", "When you do, you'll find it here, whatever its status.")}
      actionLabel={canPost ? t("mobile.confess.write", "Write") : undefined}
      onAction={canPost ? openComposer : undefined}
    />
  ) : filtered ? (
    <EmptyState
      emoji={current?.emoji ?? "🔍"}
      title={q ? t("mobile.confess.noResultsFor", "Nothing for “{q}”", { q }) : current ? t("mobile.confess.emptyCategory", "Nothing in {name} yet", { name: current.name }) : t("mobile.confess.noResults", "Nothing here yet")}
      message={t("mobile.confess.noResultsHint", "Try another category or search.")}
      actionLabel={t("mobile.confess.clearFilters", "Clear filters")}
      onAction={clear}
    />
  ) : (
    <EmptyState
      emoji="🕯️"
      title={t("mobile.confess.emptyTitle", "The wall is quiet")}
      message={t("mobile.confess.emptyMessage", "Be the first to share something you've been carrying.")}
      actionLabel={canPost ? t("mobile.confess.write", "Write") : undefined}
      onAction={canPost ? openComposer : undefined}
    />
  );

  return (
    <PageList<Cf.Item>
      area="journal"
      title={t("mobile.confess.title", "Confession wall")}
      right={
        <IconButton
          icon={searching ? "close" : "search"}
          label={searching ? t("mobile.confess.closeSearch", "Close search") : t("mobile.confess.searchLabel", "Search confessions")}
          tone="glass"
          selected={searching}
          onPress={() => {
            if (searching) setSearch("");
            setSearching((x) => !x);
          }}
        />
      }
      action={canPost ? { label: t("mobile.confess.write", "Write"), icon: "edit", onPress: openComposer } : undefined}
      controls={controls}
      intro={intro}
      data={list.isError && !list.data ? [] : list.items}
      keyExtractor={(c) => c.id}
      renderItem={({ item }) => <ConfessionCard item={item} onPress={() => open(item)} />}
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
          <Button title={t("mobile.confess.loadMoreRetry", "Couldn't load more · Try again")} icon="refresh" variant="ghost" size="sm" onPress={() => void list.fetchNextPage()} />
        ) : list.items.length && !list.hasNextPage ? (
          <View style={{ paddingTop: spacing.lg }}>
            <SupportCard />
          </View>
        ) : undefined
      }
      refreshing={list.isRefetching && !list.isFetchingNextPage}
      onRefresh={() => {
        void list.refetch();
        void cats.refetch();
      }}
    />
  );
}
