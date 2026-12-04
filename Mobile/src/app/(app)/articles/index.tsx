/** Magazine: search, category chips, a featured hero and the rest as cards (infinite). */
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { CategoryFilter, useArticleCategoryTiles, useArticles } from "@/features/content";
import { ArticleCard, ArticleCategoryTile, ArticleHeroCard } from "@/features/content/components/ArticleCard";
import { useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { EmptyState, ErrorView, LoadingView, PageList, SearchField, SectionHeader, usePageGutter } from "@/ui";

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
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("articles");
  const gutter = usePageGutter();
  const [text, setText] = useState("");
  // Opened from a website category link (/<area>/category/<slug>) → preselect it.
  const { category: linkedCategory } = useLocalSearchParams<{ category?: string }>();
  const [category, setCategory] = useState(linkedCategory ?? "");
  const q = useDebounced(text.trim().slice(0, 120), 350);
  const list = useArticles(category, q);
  // Tiles carry the emoji and list every category; fall back to the list response's chips.
  const tiles = useArticleCategoryTiles();
  const chipOptions = tiles.data?.length ? tiles.data.map((c) => ({ slug: c.slug, name: c.name, emoji: c.emoji, count: c.count })) : list.categories;

  const [featured, ...rest] = list.articles;
  const filtered = !!q || !!category;
  const categoryName = (tiles.data ?? list.categories).find((c) => c.slug === category)?.name;

  const subtitle = list.isPending
    ? t("mobile.articles.subtitle", "Stories, ideas and kind advice.")
    : categoryName && q
      ? t.plural("mobile.articles.countInMatching", list.total, { one: "{count} story in {category} matching “{q}”", other: "{count} stories in {category} matching “{q}”" }, { category: categoryName, q })
      : categoryName
        ? t.plural("mobile.articles.countIn", list.total, { one: "{count} story in {category}", other: "{count} stories in {category}" }, { category: categoryName })
        : q
          ? t.plural("mobile.articles.countMatching", list.total, { one: "{count} story matching “{q}”", other: "{count} stories matching “{q}”" }, { q })
          : t.plural("mobile.articles.count", list.total, { one: "{count} story", other: "{count} stories" });

  const clear = () => {
    setText("");
    setCategory("");
  };

  return (
    <PageList
      area="articles"
      title={t("mobile.articles.title", "Magazine")}
      subtitle={subtitle}
      controls={
        <View style={{ gap: spacing.md }}>
          <SearchField value={text} onChangeText={setText} label={t("mobile.articles.searchLabel", "Search articles")} placeholder={t("mobile.articles.searchPlaceholder", "Search stories…")} />
          {/* Unfiltered, the "Browse by category" row below does this job. */}
          {filtered ? <CategoryFilter options={chipOptions} value={category} onChange={setCategory} /> : null}
        </View>
      }
      intro={
        featured || (!filtered && tiles.data?.length) ? (
          <View style={{ gap: spacing.lg }}>
            {!filtered && tiles.data?.length ? (
              <View style={{ gap: spacing.sm }}>
                <SectionHeader emoji="🗂️" title={t("mobile.articles.browseCategories", "Browse by category")} />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gutter }} contentContainerStyle={{ paddingHorizontal: gutter, gap: spacing.md }}>
                  {tiles.data.map((c) => (
                    <ArticleCategoryTile key={c.id} tile={c} onPress={() => setCategory(c.slug)} />
                  ))}
                </ScrollView>
              </View>
            ) : null}
            {featured ? <ArticleHeroCard article={featured} onPress={() => open(featured.slug)} /> : null}
          </View>
        ) : undefined
      }
      data={featured ? rest : []}
      keyExtractor={(x) => x.id}
      renderItem={({ item }) => <ArticleCard article={item} onPress={() => open(item.slug)} />}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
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
            color={a.color}
            actionLabel={t("mobile.articles.clearFilters", "Clear filters")}
            onAction={clear}
          />
        ) : (
          <EmptyState emoji="📰" title={t("mobile.articles.emptyTitle", "No articles yet")} message={t("mobile.articles.emptyMessage", "Fresh stories from the community land here soon.")} color={a.color} />
        )
      }
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
      }}
      ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={a.color} style={{ margin: spacing.lg }} /> : undefined}
      refreshing={list.isRefetching && !list.isFetchingNextPage}
      onRefresh={() => void list.refetch()}
    />
  );
}
