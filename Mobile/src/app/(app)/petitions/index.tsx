import { useMemo, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { CategoryChips, usePetitionCategories, usePetitions } from "@/features/content";
import { PetitionCard } from "@/features/content/components/PetitionCard";
import { useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { EmptyState, ErrorView, IconButton, LoadingView, PageList, SegmentedControl } from "@/ui";

type Scope = "open" | "all";

export default function PetitionsScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("petitions");
  const [scope, setScope] = useState<Scope>("open");
  // Opened from a website category link (/<area>/category/<slug>) → preselect it.
  const { category: linkedCategory } = useLocalSearchParams<{ category?: string }>();
  const [category, setCategory] = useState(linkedCategory ?? "");
  const cats = usePetitionCategories();
  const list = usePetitions({ category, open: scope === "open", countryId: "" });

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
      <CategoryChips options={options} value={category} onChange={setCategory} palette={a} />
    </View>
  );

  const empty = list.isPending ? (
    <LoadingView />
  ) : list.isError ? (
    <ErrorView error={list.error} onRetry={() => void list.refetch()} />
  ) : category ? (
    <EmptyState
      emoji="🔍"
      title={catName ? t("mobile.petitions.emptyCategory", "Nothing in {name} yet", { name: catName }) : t("mobile.petitions.emptyThisCategory", "Nothing in this category yet")}
      message={scope === "open" ? t("mobile.petitions.emptyCategoryOpen", "No open petitions here right now.") : t("mobile.petitions.emptyCategoryAll", "No petitions here yet.")}
      color={a.color}
      actionLabel={t("mobile.petitions.clearFilters", "Clear filters")}
      onAction={() => setCategory("")}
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
      data={list.petitions}
      keyExtractor={(p) => p.id}
      renderItem={({ item }) => <PetitionCard petition={item} onPress={() => router.push(`/petitions/${item.slug}`)} />}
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
