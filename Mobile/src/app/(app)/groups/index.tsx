/**
 * Groups: browse by category or search, with your own groups in a rail on
 * top. Biggest groups first, because a group's numbers are what it lends a
 * petition or a mission.
 */
import { useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { MiniCard, Rail } from "@/features/content";
import { CategorySheet, GroupCard, groupMeta, groupStatusMeta, useGroupCategories, useGroups, useMyGroups } from "@/features/groups";
import { useT } from "@/lib/i18n";
import { alpha, useTheme } from "@/theme";
import { AppText, Emoji, EmptyState, ErrorView, Icon, LoadingMore, PageList, SearchField, SkeletonCard } from "@/ui";

function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setV(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return v;
}

export default function GroupsScreen() {
  const { spacing, colors, radius, gold, scheme } = useTheme();
  const [sheet, setSheet] = useState(false);
  const t = useT();
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim());
  const cats = useGroupCategories();
  const mine = useMyGroups();
  const list = useGroups({ category, q });

  const chosen = useMemo(() => cats.data?.find((c) => c.slug === category) ?? null, [cats.data, category]);
  const catName = chosen?.name;
  const myGroups = mine.data ?? [];

  const controls = (
    <View style={{ gap: spacing.md }}>
      <SearchField value={search} onChangeText={setSearch} label={t("mobile.groups.searchLabel", "Search groups")} placeholder={t("mobile.groups.searchPlaceholder", "Search groups")} returnKeyType="search" />
      {/* One button instead of a row of every category: the sheet shows them all at once. */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Pressable
          onPress={() => setSheet(true)}
          accessibilityRole="button"
          accessibilityLabel={chosen ? t("mobile.groups.categoryChosenA11y", "Category: {name}. Tap to choose another", { name: chosen.name }) : t("mobile.groups.explore", "Explore by category")}
          style={({ pressed }) => ({
            flexShrink: 1,
            minHeight: 44,
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.sm,
            paddingLeft: spacing.md,
            paddingRight: spacing.sm + 2,
            paddingVertical: spacing.xs + 2,
            borderRadius: radius.xl,
            borderWidth: 1,
            borderColor: chosen ? gold : scheme === "dark" ? "rgba(255,255,255,0.1)" : colors.border,
            backgroundColor: chosen ? alpha(gold, "1f") : scheme === "dark" ? "rgba(255,255,255,0.04)" : colors.surface,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          {chosen?.emoji ? (
            <Emoji size={18} color={gold}>
              {chosen.emoji}
            </Emoji>
          ) : (
            <Icon name="category" size={18} color={gold} />
          )}
          <AppText style={{ flexShrink: 1, fontSize: 14.5, lineHeight: 19, fontWeight: "600", color: chosen ? gold : colors.text }} numberOfLines={2}>
            {chosen ? chosen.name : t("mobile.groups.explore", "Explore by category")}
          </AppText>
          <Icon name="expand-more" size={20} color={chosen ? gold : colors.textMuted} />
        </Pressable>
        {chosen ? (
          <Pressable
            onPress={() => setCategory("")}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t("mobile.groups.clearCategory", "Show all categories")}
            style={({ pressed }) => ({
              width: 36,
              height: 36,
              borderRadius: 18,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: scheme === "dark" ? "rgba(255,255,255,0.06)" : colors.surfaceAlt,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Icon name="close" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      <CategorySheet visible={sheet} categories={cats.data ?? []} selected={category} onSelect={setCategory} onClose={() => setSheet(false)} />
    </View>
  );

  const intro =
    myGroups.length > 0 && !category && !q ? (
      <Rail title={t("mobile.groups.yourGroups", "Your groups")} area="groups" href="/groups/new" actionLabel={t("mobile.groups.createShort", "Create")}>
        {myGroups.map((g) => {
          const status = groupStatusMeta(g.status);
          return (
            <MiniCard
              key={g.id}
              title={g.name}
              meta={status ? status.label : groupMeta(g)}
              uri={g.coverUrl}
              emoji={g.category?.emoji ?? "👥"}
              area="groups"
              onPress={() => router.push(`/groups/${g.slug}`)}
            />
          );
        })}
      </Rail>
    ) : null;

  const empty = list.isPending ? (
    <View style={{ gap: spacing.md }}>
      <SkeletonCard />
      <SkeletonCard />
    </View>
  ) : list.isError ? (
    <ErrorView
      error={list.error}
      onRetry={() => {
        void list.refetch();
        void mine.refetch();
        void cats.refetch();
      }}
    />
  ) : category || q ? (
    <EmptyState
      emoji="🔍"
      title={q ? t("mobile.groups.noMatches", "No groups match “{q}”", { q }) : t("mobile.groups.emptyCategory", "No groups in {name} yet", { name: catName ?? "" })}
      message={t("mobile.groups.emptyFilteredMessage", "Start one, and others who care about it can join you.")}
      actionLabel={t("mobile.groups.createGroup", "Create a group")}
      onAction={() => router.push("/groups/new")}
    />
  ) : (
    <EmptyState
      emoji="👥"
      title={t("mobile.groups.emptyTitle", "No groups yet")}
      message={t("mobile.groups.emptyMessage", "Bring people together around a cause. Run missions, call for responders and back petitions as a group.")}
      actionLabel={t("mobile.groups.createGroup", "Create a group")}
      onAction={() => router.push("/groups/new")}
    />
  );

  return (
    <PageList
      area="groups"
      title={t("mobile.groups.title", "Groups")}
      back
      action={{ label: t("mobile.groups.createGroup", "Create a group"), icon: "add", onPress: () => router.push("/groups/new") }}
      controls={controls}
      intro={intro}
      data={list.groups}
      keyExtractor={(g) => g.id}
      renderItem={({ item }) => <GroupCard group={item} onPress={() => router.push(`/groups/${item.slug}`)} />}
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
        void mine.refetch();
        void cats.refetch();
      }}
    />
  );
}
