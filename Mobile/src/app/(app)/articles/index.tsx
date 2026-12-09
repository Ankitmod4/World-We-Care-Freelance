/** Magazine: search (behind the header icon), topic chips, a featured photo card and the LATEST list (infinite). */
import { useEffect, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useArticleCategoryTiles, useArticles } from "@/features/content";
import { ArticleCard, ArticleHeroCard } from "@/features/content/components/ArticleCard";
import { CategoryChips } from "@/features/content/components/Cover";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { EmptyState, ErrorView, IconButton, LoadingMore, LoadingView, PageList, SearchField, SectionHeader } from "@/ui";

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setV(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return v;
}

const open = (slug: string) => router.push({ pathname: "/articles/[slug]", params: { slug } });

export default function ArticlesScreen() {
  const { spacing, colors } = useTheme();
  const t = useT();
  const [text, setText] = useState("");
  const [searching, setSearching] = useState(false);
  // Opened from a website category link (/<area>/category/<slug>) → preselect it.
  const { category: linkedCategory } = useLocalSearchParams<{ category?: string }>();
  const [category, setCategory] = useState(linkedCategory ?? "");
  const q = useDebounced(text.trim().slice(0, 120), 350);
  const list = useArticles(category, q);
  // Tiles list every category (even empty ones); fall back to the list response's chips.
  const tiles = useArticleCategoryTiles();
  const chipOptions = tiles.data?.length ? tiles.data.map((c) => ({ slug: c.slug, name: c.name })) : list.categories;

  const [featured, ...rest] = list.articles;
  const filtered = !!q || !!category;
  const categoryName = (tiles.data ?? list.categories).find((c) => c.slug === category)?.name;
  const showSearch = searching || !!text;

  // Only a filtered list gets a count line; the plain magazine reads like the design.
  const subtitle = list.isPending || !filtered
    ? undefined
    : categoryName && q
      ? t.plural("mobile.articles.countInMatching", list.total, { one: "{count} story in {category} matching “{q}”", other: "{count} stories in {category} matching “{q}”" }, { category: categoryName, q })
      : categoryName
        ? t.plural("mobile.articles.countIn", list.total, { one: "{count} story in {category}", other: "{count} stories in {category}" }, { category: categoryName })
        : t.plural("mobile.articles.countMatching", list.total, { one: "{count} story matching “{q}”", other: "{count} stories matching “{q}”" }, { q });

  const clear = () => {
    setText("");
    setCategory("");
    setSearching(false);
  };

  return (
    <PageList
      area="articles"
      title={t("mobile.articles.title", "Magazine")}
      subtitle={subtitle}
      right={
        <IconButton
          icon={showSearch ? "close" : "search"}
          label={showSearch ? t("mobile.articles.closeSearch", "Close search") : t("mobile.articles.searchLabel", "Search articles")}
          tone="glass"
          selected={showSearch}
          onPress={() => {
            if (showSearch) setText("");
            setSearching(!showSearch);
          }}
        />
      }
      controls={
        <View style={{ gap: spacing.md }}>
          {showSearch ? (
            <SearchField value={text} onChangeText={setText} label={t("mobile.articles.searchLabel", "Search articles")} placeholder={t("mobile.articles.searchPlaceholder", "Search stories…")} autoFocus />
          ) : null}
          {chipOptions.length ? <CategoryChips options={chipOptions} value={category} onChange={setCategory} allLabel={t("mobile.articles.forYou", "For you")} accessibilityLabel={t("mobile.articles.topics", "Topics")} /> : null}
        </View>
      }
      intro={
        featured ? (
          <View style={{ gap: spacing.lg }}>
            <ArticleHeroCard article={featured} onPress={() => open(featured.slug)} />
            {rest.length ? <View style={{ marginBottom: -spacing.lg }}><SectionHeader title={t("mobile.articles.latest", "Latest")} /></View> : null}
          </View>
        ) : undefined
      }
      data={featured ? rest : []}
      keyExtractor={(x) => x.id}
      renderItem={({ item }) => <ArticleCard article={item} onPress={() => open(item.slug)} />}
      ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: colors.border }} />}
      ListEmptyComponent={
        list.isPending ? (
          <LoadingView />
        ) : list.isError ? (
          <ErrorView error={list.error} onRetry={() => void list.refetch()} />
        ) : featured ? undefined : filtered ? (
          <EmptyState
            emoji="🔍"
            title={q ? t("mobile.articles.nothingFor", "Nothing for “{q}”", { q }) : t("mobile.articles.emptyCategory", "Nothing in this category yet")}
            message={t("mobile.articles.emptyFilteredHint", "Try another word or browse every story.")}
            actionLabel={t("mobile.articles.clearFilters", "Clear filters")}
            onAction={clear}
          />
        ) : (
          <EmptyState emoji="📰" title={t("mobile.articles.emptyTitle", "No articles yet")} message={t("mobile.articles.emptyMessage", "Fresh stories from the community land here soon.")} />
        )
      }
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
      }}
      ListFooterComponent={list.isFetchingNextPage ? <LoadingMore /> : undefined}
      refreshing={list.isRefetching && !list.isFetchingNextPage}
      onRefresh={() => void list.refetch()}
    />
  );
}
