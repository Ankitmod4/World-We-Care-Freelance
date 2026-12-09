import { useMemo, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useCampaignCategories, useCampaigns } from "@/features/content";
import { CampaignCard } from "@/features/content/components/CampaignCard";
import { CountryFilter } from "@/features/content/components/CountryFilter";
import { ChipRow } from "@/features/money/components/CauseKit";
import { useCountryFilter } from "@/lib/country-filter";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { Chip, EmptyState, ErrorView, LoadingMore, PageList, SkeletonCard } from "@/ui";

type Scope = "live" | "all";

export default function CampaignsScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const [scope, setScope] = useState<Scope>("live");
  // Opened from a website category link (/<area>/category/<slug>) → preselect it.
  const { category: linkedCategory } = useLocalSearchParams<{ category?: string }>();
  const [category, setCategory] = useState(linkedCategory ?? "");
  // Campaigns in the chosen country plus the ones with no country (shown everywhere).
  const [countryId, setCountryId] = useCountryFilter();
  const cats = useCampaignCategories(countryId);
  const list = useCampaigns({ category, live: scope === "live", countryId });

  const options = useMemo(() => (cats.data ?? []).filter((c) => scope === "all" || c.liveCount > 0 || c.slug === category), [cats.data, scope, category]);
  const catName = cats.data?.find((c) => c.slug === category)?.name;

  const controls = (
    <ChipRow accessibilityLabel={t("mobile.campaigns.filtersA11y", "Filter campaigns")}>
      <Chip label={t("mobile.campaigns.scopeAll", "All")} active={!category} onPress={() => setCategory("")} />
      <Chip label={t("mobile.campaigns.mine", "Mine")} onPress={() => router.push("/campaigns/mine")} />
      {options.map((c) => (
        <Chip key={c.slug} label={c.name} active={category === c.slug} onPress={() => setCategory(category === c.slug ? "" : c.slug)} />
      ))}
      <CountryFilter value={countryId} onChange={setCountryId} />
      <Chip label={t("mobile.campaigns.finishedToo", "Finished too")} highlight active={scope === "all"} onPress={() => setScope(scope === "all" ? "live" : "all")} />
    </ChipRow>
  );

  const empty = list.isPending ? (
    <View style={{ gap: spacing.md }}>
      <SkeletonCard />
      <SkeletonCard />
    </View>
  ) : list.isError ? (
    <ErrorView error={list.error} onRetry={() => void list.refetch()} />
  ) : category || countryId ? (
    <EmptyState
      emoji="🔍"
      title={catName ? t("mobile.campaigns.emptyCategory", "Nothing in {name} yet", { name: catName }) : category ? t("mobile.campaigns.emptyThisCategory", "Nothing in this category yet") : t("mobile.campaigns.emptyCountry", "Nothing in this country yet")}
      message={scope === "live" ? t("mobile.campaigns.emptyCategoryLive", "No live campaigns here right now.") : t("mobile.campaigns.emptyCategoryAll", "No campaigns here yet.")}
      actionLabel={t("mobile.campaigns.clearFilters", "Clear filters")}
      onAction={() => {
        setCategory("");
        setCountryId("");
      }}
    />
  ) : (
    <EmptyState
      emoji="📣"
      title={scope === "live" ? t("mobile.campaigns.emptyLiveTitle", "No live campaigns right now") : t("mobile.campaigns.emptyAllTitle", "No campaigns yet")}
      message={t("mobile.campaigns.emptyMessage", "Have a cause people could rally around? Pitch it and our team will help it launch.")}
      actionLabel={t("mobile.campaigns.startCampaign", "Start a campaign")}
      onAction={() => router.push("/campaigns/new")}
    />
  );

  return (
    <PageList
      area="campaigns"
      title={t("mobile.campaigns.title", "Campaigns")}
      action={{ label: t("mobile.campaigns.startCampaign", "Start a campaign"), icon: "add", onPress: () => router.push("/campaigns/new") }}
      controls={controls}
      data={list.campaigns}
      keyExtractor={(c) => c.id}
      renderItem={({ item }) => <CampaignCard campaign={item} onPress={() => router.push(`/campaigns/${item.slug}`)} />}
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
