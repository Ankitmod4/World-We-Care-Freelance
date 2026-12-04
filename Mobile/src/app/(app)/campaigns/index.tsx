import { useMemo, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { CategoryChips, useCampaignCategories, useCampaigns } from "@/features/content";
import { CampaignCard } from "@/features/content/components/CampaignCard";
import { CountryFilter } from "@/features/content/components/CountryFilter";
import { useCountryFilter } from "@/lib/country-filter";
import { useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { EmptyState, ErrorView, IconButton, LoadingView, PageList, SegmentedControl } from "@/ui";

type Scope = "live" | "all";

export default function CampaignsScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("campaigns");
  const [scope, setScope] = useState<Scope>("live");
  // Opened from a website category link (/<area>/category/<slug>) → preselect it.
  const { category: linkedCategory } = useLocalSearchParams<{ category?: string }>();
  const [category, setCategory] = useState(linkedCategory ?? "");
  // Campaigns in the chosen country plus the ones with no country (shown everywhere).
  const [countryId, setCountryId] = useCountryFilter();
  const cats = useCampaignCategories(countryId);
  const list = useCampaigns({ category, live: scope === "live", countryId });

  const options = useMemo(
    () =>
      (cats.data ?? [])
        .filter((c) => scope === "all" || c.liveCount > 0 || c.slug === category)
        .map((c) => ({ slug: c.slug, name: c.name, emoji: c.emoji, count: scope === "live" ? c.liveCount : undefined })),
    [cats.data, scope, category],
  );
  const liveTotal = (cats.data ?? []).reduce((n, c) => n + c.liveCount, 0);
  const catName = cats.data?.find((c) => c.slug === category)?.name;

  const controls = (
    <View style={{ gap: spacing.md }}>
      <SegmentedControl<Scope>
        options={[
          { value: "live", label: t("mobile.campaigns.statusLive", "Live"), count: cats.data ? liveTotal : undefined },
          { value: "all", label: t("mobile.campaigns.scopeAll", "All") },
        ]}
        value={scope}
        onChange={setScope}
        color={a.strong}
        accessibilityLabel={t("mobile.campaigns.scopeA11y", "Which campaigns to show")}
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
      title={catName ? t("mobile.campaigns.emptyCategory", "Nothing in {name} yet", { name: catName }) : category ? t("mobile.campaigns.emptyThisCategory", "Nothing in this category yet") : t("mobile.campaigns.emptyCountry", "Nothing in this country yet")}
      message={scope === "live" ? t("mobile.campaigns.emptyCategoryLive", "No live campaigns here right now.") : t("mobile.campaigns.emptyCategoryAll", "No campaigns here yet.")}
      color={a.color}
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
      color={a.color}
      actionLabel={t("mobile.campaigns.startCampaign", "Start a campaign")}
      onAction={() => router.push("/campaigns/new")}
    />
  );

  return (
    <PageList
      area="campaigns"
      title={t("mobile.campaigns.title", "Campaigns 📣")}
      subtitle={t("mobile.campaigns.subtitle", "Causes the community is rallying around.")}
      action={{ label: t("mobile.campaigns.start", "Start"), icon: "add", onPress: () => router.push("/campaigns/new") }}
      right={<IconButton icon="person-outline" label={t("mobile.campaigns.myCampaigns", "My campaigns")} tone="glass" onPress={() => router.push("/campaigns/mine")} />}
      controls={controls}
      data={list.campaigns}
      keyExtractor={(c) => c.id}
      renderItem={({ item }) => <CampaignCard campaign={item} showSupport onPress={() => router.push(`/campaigns/${item.slug}`)} />}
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
