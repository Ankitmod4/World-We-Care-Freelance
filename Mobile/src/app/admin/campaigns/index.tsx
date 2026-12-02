import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, campaignsAdmin, readableDateTime, useAdminQuery } from "@/features/admin";
import { msg, useT, type Msg } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { useArea, useTheme } from "@/theme";
import { Chip, EmptyState, ErrorView, LoadingView, PageList, StatusPill } from "@/ui";
import type { AdminContent } from "@/types/api-types";

type Status = NonNullable<AdminContent.AdminCampaignListQuery["status"]>;
const STATUSES: readonly { value: Status; label: Msg }[] = [
  { value: "ALL", label: msg("mobile.admin.campaignsFilterAll", "All") },
  { value: "PENDING", label: msg("mobile.admin.campaignsFilterPending", "Pending review") },
  { value: "PUBLISHED", label: msg("mobile.admin.campaignsFilterPublished", "Published") },
  { value: "DRAFT", label: msg("mobile.admin.campaignsFilterDrafts", "Drafts") },
  { value: "REJECTED", label: msg("mobile.admin.campaignsFilterRejected", "Rejected") },
  { value: "ARCHIVED", label: msg("mobile.admin.campaignsFilterArchived", "Archived") },
  { value: "UNCATEGORISED", label: msg("mobile.admin.campaignsUncategorised", "Uncategorised") },
];

export default function AdminCampaigns() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("campaigns");
  const [status, setStatus] = useState<Status>("ALL");
  const list = useAdminQuery(adminKey("campaigns", status), () => campaignsAdmin.list(status));
  const items = list.data?.campaigns ?? [];

  return (
    <PageList
      area="campaigns"
      title={t("mobile.admin.campaignsTitle", "Campaigns 📣")}
      subtitle={
        list.data
          ? t.plural("mobile.admin.campaignsCount", items.length, { one: "{count} campaign", other: "{count} campaigns" })
          : t("mobile.admin.campaignsSubtitle", "Causes the community rallies around")
      }
      action={{ label: t("mobile.admin.campaignsNew", "New"), icon: "add", onPress: () => router.push("/admin/campaigns/new") }}
      controls={
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {STATUSES.map((s) => (
            <Chip key={s.value} label={t.msg(s.label)} color={a.color} activeColor={a.strong} textColor={a.text} active={status === s.value} onPress={() => setStatus(s.value)} />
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
              {item.category ? <StatusPill label={`${item.category.emoji ?? ""} ${item.category.name}`.trim()} color={a.color} /> : <StatusPill label={t("mobile.admin.campaignsUncategorised", "Uncategorised")} color={a.second} />}
              {item.submittedByUserId ? <StatusPill
                  label={t("mobile.admin.campaignsMemberPill", "Member: {name}", { name: item.submitterNameSnapshot ?? t("mobile.admin.campaignsUnknownMember", "unknown") })}
                  color={a.second}
                /> : null}
            </>
          }
          meta={[
            t("mobile.admin.campaignsSupporters", "{count} supporters", { count: t.number(item.supporterCount) }),
            t("mobile.admin.campaignsAttachedCounts", "{articles} articles · {events} events", { articles: t.number(item._count.articles), events: t.number(item._count.events) }),
            item.startsAt ? t("mobile.admin.campaignsFrom", "from {date}", { date: readableDateTime(item.startsAt) }) : null,
            t("mobile.admin.campaignsUpdatedAgo", "updated {ago}", { ago: timeAgo(item.updatedAt) }),
            item.reviewNote ? t("mobile.admin.campaignsRowNote", "Note: {note}", { note: item.reviewNote }) : null,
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
            title={
              status === "PENDING"
                ? t("mobile.admin.campaignsEmptyPendingTitle", "Nothing waiting for review")
                : status === "UNCATEGORISED"
                  ? t("mobile.admin.campaignsEmptyUncategorisedTitle", "Every campaign has a category")
                  : t("mobile.admin.campaignsEmptyTitle", "No campaigns here")
            }
            message={
              status === "PENDING"
                ? t("mobile.admin.campaignsEmptyPendingMessage", "Member submissions will show up here.")
                : status === "UNCATEGORISED"
                  ? t("mobile.admin.campaignsEmptyUncategorisedMessage", "Campaigns without a category can't be published — they'll show up here.")
                  : t("mobile.admin.campaignsEmptyMessage", "Start a campaign and attach articles and events to it.")
            }
            color={a.color}
            actionLabel={status === "PENDING" ? undefined : t("mobile.admin.campaignsNewCampaign", "New campaign")}
            onAction={status === "PENDING" ? undefined : () => router.push("/admin/campaigns/new")}
          />
        )
      }
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
