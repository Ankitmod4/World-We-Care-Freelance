import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, campaignsAdmin, readableDateTime, useAdminQuery } from "@/features/admin";
import { timeAgo } from "@/lib/utils/time-ago";
import { useArea, useTheme } from "@/theme";
import { Chip, EmptyState, ErrorView, LoadingView, PageList, StatusPill } from "@/ui";
import type { AdminContent } from "@/types/api-types";

type Status = NonNullable<AdminContent.AdminCampaignListQuery["status"]>;
const STATUSES: readonly { value: Status; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "PENDING", label: "Pending review" },
  { value: "PUBLISHED", label: "Published" },
  { value: "DRAFT", label: "Drafts" },
  { value: "REJECTED", label: "Rejected" },
  { value: "ARCHIVED", label: "Archived" },
  { value: "UNCATEGORISED", label: "Uncategorised" },
];

export default function AdminCampaigns() {
  const { spacing } = useTheme();
  const a = useArea("campaigns");
  const [status, setStatus] = useState<Status>("ALL");
  const list = useAdminQuery(adminKey("campaigns", status), () => campaignsAdmin.list(status));
  const items = list.data?.campaigns ?? [];

  return (
    <PageList
      area="campaigns"
      title="Campaigns 📣"
      subtitle={list.data ? `${items.length} campaign${items.length === 1 ? "" : "s"}` : "Causes the community rallies around"}
      action={{ label: "New", icon: "add", onPress: () => router.push("/admin/campaigns/new") }}
      controls={
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {STATUSES.map((s) => (
            <Chip key={s.value} label={s.label} color={a.color} activeColor={a.strong} textColor={a.text} active={status === s.value} onPress={() => setStatus(s.value)} />
          ))}
        </View>
      }
      data={items}
      keyExtractor={(x) => x.id}
      renderItem={({ item }) => (
        <AdminRow
          title={item.title}
          subtitle={item.summary}
          status={item.status}
          pills={
            <>
              {item.category ? <StatusPill label={`${item.category.emoji ?? ""} ${item.category.name}`.trim()} color={a.color} /> : <StatusPill label="Uncategorised" color={a.second} />}
              {item.submittedByUserId ? <StatusPill label={`Member: ${item.submitterNameSnapshot ?? "unknown"}`} color={a.second} /> : null}
            </>
          }
          meta={[
            `${item.supporterCount} supporters`,
            `${item._count.articles} articles · ${item._count.events} events`,
            item.startsAt ? `from ${readableDateTime(item.startsAt)}` : null,
            `updated ${timeAgo(item.updatedAt)}`,
          ]
            .filter(Boolean)
            .join(" · ")}
          imageUrl={item.coverUrl}
          emoji={item.emoji ?? "📣"}
          gradient={[a.color, a.deep]}
          onPress={() => router.push({ pathname: "/admin/campaigns/[id]", params: { id: item.id } })}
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
            emoji={status === "PENDING" || status === "UNCATEGORISED" ? "✅" : "📣"}
            title={status === "PENDING" ? "Nothing waiting for review" : status === "UNCATEGORISED" ? "Every campaign has a category" : "No campaigns here"}
            message={
              status === "PENDING"
                ? "Member submissions will show up here."
                : status === "UNCATEGORISED"
                  ? "Campaigns without a category can't be published — they'll show up here."
                  : "Start a campaign and attach articles and events to it."
            }
            color={a.color}
            actionLabel={status === "PENDING" ? undefined : "New campaign"}
            onAction={status === "PENDING" ? undefined : () => router.push("/admin/campaigns/new")}
          />
        )
      }
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
