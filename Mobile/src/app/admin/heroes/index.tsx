import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, heroesAdmin, useAdminPagedQuery } from "@/features/admin";
import { useDebounced } from "@/features/places";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { useArea, useTheme } from "@/theme";
import { EmptyState, ErrorView, LoadingView, PageList, SearchField, SegmentedControl, StatusPill } from "@/ui";
import type { AdminContent } from "@/types/api-types";

type Status = AdminContent.AdminTownHeroStatus | "ALL";

export default function AdminHeroes() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("social");
  const [status, setStatus] = useState<Status>("PENDING");
  const [q, setQ] = useState("");
  const query = useDebounced(q.trim(), 300);
  const list = useAdminPagedQuery(adminKey("heroes", status, query), (page) => heroesAdmin.list({ status, q: query || undefined, page, perPage: 30 }));
  const heroes = list.data?.pages.flatMap((p) => p.heroes) ?? [];
  const first = list.data?.pages[0];

  return (
    <PageList
      area="social"
      title={t("mobile.admin.heroesTitle", "Town heroes ⭐")}
      subtitle={
        first
          ? t("mobile.admin.heroesSubtitleCounts", "{pending} nominations waiting · {total} shown here", { pending: t.number(first.pendingCount), total: t.number(first.total) })
          : t("mobile.admin.heroesSubtitle", "Nominations from members")
      }
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField value={q} onChangeText={setQ} label={t("mobile.admin.heroesSearchLabel", "Search heroes")} placeholder={t("mobile.admin.heroesSearchPlaceholder", "Search name or town")} />
          <SegmentedControl<Status>
            options={[
              { value: "PENDING", label: t("mobile.admin.heroesFilterPending", "Pending"), count: first?.pendingCount },
              { value: "APPROVED", label: t("mobile.admin.heroesFilterPublished", "Published") },
              { value: "REJECTED", label: t("mobile.admin.heroesFilterRejected", "Rejected") },
              { value: "ALL", label: t("mobile.admin.heroesFilterAll", "All") },
            ]}
            value={status}
            onChange={setStatus}
            color={a.strong}
          />
        </View>
      }
      data={heroes}
      keyExtractor={(x) => x.id}
      renderItem={({ item }) => (
        <AdminRow
          title={item.heroName}
          subtitle={item.summary ?? item.body.slice(0, 140)}
          status={item.status}
          pills={
            <>
              <StatusPill label={`${item.category.emoji ?? ""} ${item.category.name}`.trim()} color={a.color} />
              {item.isFeatured ? <StatusPill label={t("mobile.admin.heroesFeaturedPill", "★ Featured")} color={a.second} /> : null}
            </>
          }
          meta={[
            item.town,
            item.isAnonymous
              ? t("mobile.admin.heroesNominatedByAnon", "nominated by {name} (anonymous)", { name: item.nominatorRealName ?? item.nominatorName ?? t("mobile.admin.heroesAMember", "a member") })
              : t("mobile.admin.heroesNominatedBy", "nominated by {name}", { name: item.nominatorRealName ?? item.nominatorName ?? t("mobile.admin.heroesAMember", "a member") }),
            t("mobile.admin.heroesHearts", "{count} hearts", { count: t.number(item.heartCount) }),
            timeAgo(item.createdAt),
          ]
            .filter(Boolean)
            .join(" · ")}
          imageUrl={item.photoUrl}
          emoji={item.category.emoji ?? "⭐"}
          gradient={[a.color, a.deep]}
          onPress={() => router.push({ pathname: "/admin/heroes/[id]", params: { id: item.id } })}
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={
        list.isPending ? (
          <LoadingView />
        ) : list.isError ? (
          <ErrorView error={list.error} onRetry={() => list.refetch()} />
        ) : (
          <EmptyState
            emoji={status === "PENDING" ? "✅" : "⭐"}
            title={status === "PENDING" ? t("mobile.admin.heroesEmptyPendingTitle", "No nominations waiting") : t("mobile.admin.heroesNothingHere", "Nothing here")}
            message={t("mobile.admin.heroesEmptyMessage", "Members nominate heroes from the app.")}
            color={a.color}
          />
        )
      }
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
      }}
      ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={a.color} style={{ margin: spacing.lg }} accessibilityLabel={t("mobile.admin.heroesLoadingMore", "Loading more nominations")} /> : undefined}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
