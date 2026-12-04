import { useMemo, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { CategoryChips, usePetitionCategories, usePetitions } from "@/features/content";
import { CountryFilter } from "@/features/content/components/CountryFilter";
import { PetitionCard } from "@/features/content/components/PetitionCard";
import { useCountryFilter } from "@/lib/country-filter";
import { useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { EmptyState, ErrorView, GroupHeading, IconButton, LoadingView, PageList, SegmentedControl } from "@/ui";
import type { Content as C } from "@/types/api-types";

type Scope = "open" | "all";
type Row = { kind: "heading"; key: string; label: string; count: number } | { kind: "petition"; key: string; petition: C.PetitionCard };

export default function PetitionsScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("petitions");
  const [scope, setScope] = useState<Scope>("open");
  // Opened from a website category link (/<area>/category/<slug>) → preselect it.
  const { category: linkedCategory } = useLocalSearchParams<{ category?: string }>();
  const [category, setCategory] = useState(linkedCategory ?? "");
  const [countryId, setCountryId] = useCountryFilter();
  const cats = usePetitionCategories(countryId);
  const list = usePetitions({ category, open: scope === "open", countryId });

  // "All" splits what has loaded into an Open and a Closed section (like the website).
  const rows = useMemo<Row[]>(() => {
    const card = (p: C.PetitionCard): Row => ({ kind: "petition", key: p.id, petition: p });
    if (scope === "open") return list.petitions.map(card);
    const open = list.petitions.filter((p) => p.open);
    const closed = list.petitions.filter((p) => !p.open);
    return [
      ...(open.length ? [{ kind: "heading" as const, key: "h-open", label: t("mobile.petitions.statusOpen", "Open"), count: open.length }, ...open.map(card)] : []),
      ...(closed.length ? [{ kind: "heading" as const, key: "h-closed", label: t("mobile.petitions.statusClosed", "Closed"), count: closed.length }, ...closed.map(card)] : []),
    ];
  }, [list.petitions, scope, t]);

  // Hide empty categories while showing open petitions (Design.md §6); keep the selected one visible.
  const options = useMemo(
    () =>
      (cats.data ?? [])
        .filter((c) => scope === "all" || c.openCount > 0 || c.slug === category)
        .map((c) => ({ slug: c.slug, name: c.name, emoji: c.emoji, count: scope === "open" ? c.openCount : undefined })),
    [cats.data, scope, category],
  );
  const openTotal = (cats.data ?? []).reduce((n, c) => n + c.openCount, 0);
  const catName = cats.data?.find((c) => c.slug === category)?.name;

  const controls = (
    <View style={{ gap: spacing.md }}>
      <SegmentedControl<Scope>
        options={[
          { value: "open", label: t("mobile.petitions.statusOpen", "Open"), count: cats.data ? openTotal : undefined },
          { value: "all", label: t("mobile.petitions.scopeAll", "All") },
        ]}
        value={scope}
        onChange={setScope}
        color={a.strong}
        accessibilityLabel={t("mobile.petitions.scopeA11y", "Which petitions to show")}
      />
      <CountryFilter value={countryId} onChange={setCountryId} />
      <CategoryChips options={options} value={category} onChange={setCategory} palette={a} />
    </View>
  );

  const empty = list.isPending ? (
    <LoadingView />
  ) : list.isError ? (
    <ErrorView error={list.error} onRetry={() => void list.refetch()} />
  ) : category || countryId ? (
    <EmptyState
      emoji="🔍"
      title={catName ? t("mobile.petitions.emptyCategory", "Nothing in {name} yet", { name: catName }) : category ? t("mobile.petitions.emptyThisCategory", "Nothing in this category yet") : t("mobile.petitions.emptyCountry", "Nothing in this country yet")}
      message={scope === "open" ? t("mobile.petitions.emptyCategoryOpen", "No open petitions here right now.") : t("mobile.petitions.emptyCategoryAll", "No petitions here yet.")}
      color={a.color}
      actionLabel={t("mobile.petitions.clearFilters", "Clear filters")}
      onAction={() => {
        setCategory("");
        setCountryId("");
      }}
    />
  ) : (
    <EmptyState
      emoji="📜"
      title={scope === "open" ? t("mobile.petitions.emptyOpenTitle", "No open petitions right now") : t("mobile.petitions.emptyAllTitle", "No petitions yet")}
      message={t("mobile.petitions.emptyMessage", "Something you want changed? Start the first one and gather support.")}
      color={a.color}
      actionLabel={t("mobile.petitions.startPetition", "Start a petition")}
      onAction={() => router.push("/petitions/new")}
    />
  );

  return (
    <PageList
      area="petitions"
      title={t("mobile.petitions.title", "Petitions 📜")}
      subtitle={t("mobile.petitions.subtitle", "Ask for change together — every signature counts.")}
      action={{ label: t("mobile.petitions.start", "Start"), icon: "add", onPress: () => router.push("/petitions/new") }}
      right={<IconButton icon="person-outline" label={t("mobile.petitions.myPetitions", "My petitions")} tone="glass" onPress={() => router.push("/petitions/mine")} />}
      controls={controls}
      data={rows}
      keyExtractor={(r) => r.key}
      renderItem={({ item }) =>
        item.kind === "heading" ? (
          <View style={{ paddingTop: spacing.sm }}>
            <GroupHeading label={item.label} count={item.count} color={a.text} />
          </View>
        ) : (
          <PetitionCard petition={item.petition} onPress={() => router.push(`/petitions/${item.petition.slug}`)} />
        )
      }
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
      }}
    />
  );
}
