import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, heroesAdmin, useAdminQuery } from "@/features/admin";
import { timeAgo } from "@/lib/utils/time-ago";
import { useArea, useTheme } from "@/theme";
import { EmptyState, ErrorView, LoadingView, PageList, SearchField, SegmentedControl, StatusPill } from "@/ui";
import type { AdminContent } from "@/types/api-types";

type Status = AdminContent.AdminTownHeroStatus | "ALL";

export default function AdminHeroes() {
  const { spacing } = useTheme();
  const a = useArea("social");
  const [status, setStatus] = useState<Status>("PENDING");
  const [q, setQ] = useState("");
  const list = useAdminQuery(adminKey("heroes", status, q.trim()), () => heroesAdmin.list({ status, q: q.trim() || undefined }));
  const heroes = list.data?.heroes ?? [];

  return (
    <PageList
      area="social"
      title="Town heroes ⭐"
      subtitle={list.data ? `${list.data.pendingCount} nominations waiting` : "Nominations from members"}
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField value={q} onChangeText={setQ} label="Search heroes" placeholder="Search name, town or story" />
          <SegmentedControl<Status>
            options={[
              { value: "PENDING", label: "Pending", count: list.data?.pendingCount },
              { value: "APPROVED", label: "Published" },
              { value: "REJECTED", label: "Rejected" },
              { value: "ALL", label: "All" },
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
              {item.isFeatured ? <StatusPill label="★ Featured" color={a.second} /> : null}
            </>
          }
          meta={[item.town, `nominated by ${item.nominatorRealName ?? item.nominatorName ?? "a member"}${item.isAnonymous ? " (anonymous)" : ""}`, `${item.heartCount} hearts`, timeAgo(item.createdAt)].filter(Boolean).join(" · ")}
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
          <EmptyState emoji={status === "PENDING" ? "✅" : "⭐"} title={status === "PENDING" ? "No nominations waiting" : "Nothing here"} message="Members nominate heroes from the app." color={a.color} />
        )
      }
      ListFooterComponent={heroes.length >= 50 ? <View style={{ height: spacing.lg }} /> : undefined}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
