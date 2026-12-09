import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useCountries } from "@/features/auth";
import { HeroCard, useHeroCategories, useHeroes } from "@/features/heroes";
import { countryLabel, useDebounced } from "@/features/places";
import { useCountryFilter } from "@/lib/country-filter";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Chip, EmptyState, ErrorView, IconButton, LoadingMore, PageList, SearchField, SelectField, SkeletonCard, usePageGutter } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";

export default function TownHeroesScreen() {
  const { spacing } = useTheme();
  const gutter = usePageGutter();
  const t = useT();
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
  const list = useHeroes({ category, q, countryId });
  const filtered = !!(category || q || countryId);
  const countryName = countryOptions.find((c) => c.value === countryId)?.label;
  const [searching, setSearching] = useState(false);

  const clear = () => {
    setCategory("");
    setSearch("");
    setCountryId("");
  };

  const controls = searching ? (
    <View style={{ gap: spacing.md }}>
      <SearchField value={search} onChangeText={setSearch} label={t("mobile.heroes.searchLabel", "Search town heroes")} placeholder={t("mobile.heroes.searchPlaceholder", "Search by name or town")} returnKeyType="search" autoFocus={!search} />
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
  ) : undefined;

  const intro = (
    <View style={{ gap: spacing.md, marginTop: searching ? 0 : -spacing.xs }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -gutter }}
        contentContainerStyle={{ paddingHorizontal: gutter, gap: spacing.sm, alignItems: "center", paddingVertical: spacing.xxs }}
        accessibilityRole="tablist"
        accessibilityLabel={t("mobile.heroes.categoriesA11y", "What they do")}
      >
        <Chip label={t("mobile.heroes.all", "All")} active={!category} onPress={() => setCategory("")} />
        {(cats.data ?? [])
          .filter((c) => c.publicCount > 0 || c.slug === category)
          .map((c) => (
            <Chip key={c.slug} label={c.name} active={c.slug === category} onPress={() => setCategory(c.slug === category ? "" : c.slug)} />
          ))}
      </ScrollView>
      {filtered ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
            {countryName ? t("mobile.heroes.showingIn", "Showing heroes in {country}", { country: countryName }) : q ? t("mobile.heroes.resultsFor", "Results for “{q}”", { q }) : t("mobile.heroes.results", "Results")}
          </AppText>
          <Button title={t("mobile.heroes.clear", "Clear")} icon="close" variant="ghost" size="sm" onPress={clear} accessibilityLabel={t("mobile.heroes.clearFilters", "Clear filters")} />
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
  ) : filtered ? (
    <EmptyState
      emoji="🔍"
      title={q ? t("mobile.heroes.noResultsFor", "No heroes for “{q}”", { q }) : t("mobile.heroes.noResults", "No heroes here yet")}
      message={t("mobile.heroes.noResultsHint", "Try another category or search — or nominate someone you know.")}
      actionLabel={t("mobile.heroes.clearFilters", "Clear filters")}
      onAction={clear}
    />
  ) : (
    <EmptyState
      emoji="🦸"
      title={t("mobile.heroes.emptyTitle", "No town heroes yet")}
      message={t("mobile.heroes.emptyMessage", "Know someone who quietly makes your town better? Tell us about them.")}
      actionLabel={t("mobile.heroes.nominateSomeone", "Nominate someone")}
      onAction={() => router.push("/town-heroes/new")}
    />
  );

  return (
    <PageList<PM.TownHero>
      area="heroes"
      title={t("mobile.heroes.title", "Town heroes")}
      back={false}
      right={
        <IconButton
          icon={searching ? "close" : "search"}
          label={searching ? t("mobile.heroes.closeSearch", "Close search") : t("mobile.heroes.searchLabel", "Search town heroes")}
          tone="glass"
          selected={searching}
          onPress={() => {
            if (searching) setSearch("");
            setSearching((x) => !x);
          }}
        />
      }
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
      ListFooterComponent={list.isFetchingNextPage ? <LoadingMore /> : undefined}
      refreshing={list.isRefetching && !list.isFetchingNextPage}
      onRefresh={() => {
        void list.refetch();
        void cats.refetch();
      }}
    />
  );
}
