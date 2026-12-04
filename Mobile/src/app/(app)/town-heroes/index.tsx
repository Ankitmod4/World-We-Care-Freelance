import { useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useCountries } from "@/features/auth";
import { CategoryChips } from "@/features/content";
import { HeroCard, HeroTile, useHeroCategories, useHeroes, useHeroHighlights } from "@/features/heroes";
import { countryLabel, useDebounced } from "@/features/places";
import { useCountryFilter } from "@/lib/country-filter";
import { useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, LoadingView, PageList, SearchField, SectionHeader, SelectField, usePageGutter } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";

export default function TownHeroesScreen() {
  const { spacing } = useTheme();
  const gutter = usePageGutter();
  const t = useT();
  const a = useArea("heroes");
  // Opened from a website category link (/<area>/category/<slug>) → preselect it.
  const { category: linkedCategory } = useLocalSearchParams<{ category?: string }>();
  const [category, setCategory] = useState(linkedCategory ?? "");
  const [search, setSearch] = useState("");
  const [countryId, setCountryId] = useCountryFilter();
  const q = useDebounced(search.trim(), 300);

  const countries = useCountries();
  const countryOptions = useMemo(
    () =>
      (countries.data ?? [])
        .map((c) => ({ value: c.id, label: countryLabel(c, t.locale), emoji: c.emojiFlag }))
        .sort((x, y) => x.label.localeCompare(y.label, t.locale)),
    [countries.data, t.locale],
  );
  const cats = useHeroCategories(countryId);
  const highlights = useHeroHighlights(countryId);
  const list = useHeroes({ category, q, countryId });
  const filtered = !!(category || q || countryId);
  const showStrip = !filtered && (highlights.data?.length ?? 0) > 0;

  const clear = () => {
    setCategory("");
    setSearch("");
    setCountryId("");
  };

  const controls = (
    <View style={{ gap: spacing.md }}>
      <SearchField value={search} onChangeText={setSearch} label={t("mobile.heroes.searchLabel", "Search town heroes")} placeholder={t("mobile.heroes.searchPlaceholder", "Search by name, town or story")} returnKeyType="search" />
      <CategoryChips
        options={(cats.data ?? []).map((c) => ({ slug: c.slug, name: c.name, emoji: c.emoji, count: c.publicCount || undefined }))}
        value={category}
        onChange={setCategory}
        palette={a}
      />
    </View>
  );

  const intro = (
    <View style={{ gap: spacing.lg }}>
      {showStrip ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title={t("mobile.heroes.spotlight", "Spotlight ✨")} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gutter }} contentContainerStyle={{ paddingHorizontal: gutter, gap: spacing.md }}>
            {(highlights.data ?? []).map((h) => (
              <HeroTile key={h.id} hero={h} onPress={() => router.push(`/town-heroes/${h.slug}`)} />
            ))}
          </ScrollView>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-end", flexWrap: "wrap" }}>
        <View style={{ flex: 1, minWidth: 200 }}>
          <SelectField
            label={t("mobile.heroes.country", "Country")}
            value={countryId}
            options={countryOptions}
            onChange={setCountryId}
            onClear={() => setCountryId("")}
            clearLabel={t("mobile.heroes.everywhere", "Everywhere")}
            placeholder={countries.isPending ? t("mobile.heroes.loading", "Loading…") : t("mobile.heroes.everywhere", "Everywhere")}
            searchable
          />
        </View>
        {filtered ? <Button title={t("mobile.heroes.clear", "Clear")} icon="close" variant="ghost" size="sm" color={a.text} onPress={clear} accessibilityLabel={t("mobile.heroes.clearFilters", "Clear filters")} /> : null}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <AppText variant="section" style={{ flex: 1 }} accessibilityRole="header">
          {filtered ? t("mobile.heroes.results", "Results 🔎") : t("mobile.heroes.wall", "The wall 🧱")}
        </AppText>
        <Button title={t("mobile.heroes.nominate", "Nominate")} icon="volunteer-activism" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => router.push("/town-heroes/new")} />
      </View>
    </View>
  );

  const empty = list.isPending ? (
    <LoadingView />
  ) : list.isError ? (
    <ErrorView error={list.error} onRetry={() => void list.refetch()} />
  ) : filtered ? (
    <EmptyState
      emoji="🔍"
      title={q ? t("mobile.heroes.noResultsFor", "No heroes for “{q}”", { q }) : t("mobile.heroes.noResults", "No heroes here yet")}
      message={t("mobile.heroes.noResultsHint", "Try another category or search — or nominate someone you know.")}
      color={a.color}
      actionLabel={t("mobile.heroes.clearFilters", "Clear filters")}
      onAction={clear}
    />
  ) : (
    <EmptyState
      emoji="🦸"
      title={t("mobile.heroes.emptyTitle", "No town heroes yet")}
      message={t("mobile.heroes.emptyMessage", "Know someone who quietly makes your town better? Tell us about them.")}
      color={a.color}
      actionLabel={t("mobile.heroes.nominateSomeone", "Nominate someone")}
      onAction={() => router.push("/town-heroes/new")}
    />
  );

  return (
    <PageList<PM.TownHero>
      area="heroes"
      title={t("mobile.heroes.title", "Town heroes 🦸")}
      subtitle={t("mobile.heroes.subtitle", "The neighbours who make a difference — nominated by people who noticed.")}
      back
      action={{ label: t("mobile.heroes.nominate", "Nominate"), icon: "add", onPress: () => router.push("/town-heroes/new") }}
      controls={controls}
      intro={intro}
      data={list.isError && !list.data ? [] : list.heroes}
      keyExtractor={(h) => h.id}
      renderItem={({ item }) => <HeroCard hero={item} onPress={() => router.push(`/town-heroes/${item.slug}`)} />}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      ListEmptyComponent={empty}
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
      }}
      ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={a.color} style={{ margin: spacing.lg }} /> : undefined}
      refreshing={list.isRefetching && !list.isFetchingNextPage}
      onRefresh={() => {
        void list.refetch();
        void cats.refetch();
        void highlights.refetch();
      }}
    />
  );
}
