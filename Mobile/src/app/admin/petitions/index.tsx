import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, petitionsAdmin, useAdminQuery } from "@/features/admin";
import { useDebounced } from "@/features/places";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { useArea, useTheme } from "@/theme";
import { EmptyState, ErrorView, LoadingView, PageList, SearchField, SegmentedControl, StatusPill } from "@/ui";
import type { AdminContent } from "@/types/api-types";

type Status = AdminContent.AdminPetitionStatus | "ALL";

export default function AdminPetitions() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("petitions");
  const [status, setStatus] = useState<Status>("PENDING");
  const [q, setQ] = useState("");
  const query = useDebounced(q.trim(), 300);
  const list = useAdminQuery(adminKey("petitions", status, query), () => petitionsAdmin.list({ status, q: query || undefined }));
  const items = list.data?.petitions ?? [];

  return (
    <PageList
      area="petitions"
      title={t("mobile.admin.petitionsTitle", "Petitions 📜")}
      subtitle={
        list.data
          ? items.length >= 200
            ? t("mobile.admin.petitionsShownCapped", "{count} shown (first 200)", { count: t.number(items.length) })
            : t("mobile.admin.petitionsShown", "{count} shown", { count: t.number(items.length) })
          : t("mobile.admin.petitionsSubtitle", "Member petitions")
      }
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField value={q} onChangeText={setQ} label={t("mobile.admin.petitionsSearchLabel", "Search petitions")} placeholder={t("mobile.admin.petitionsSearchPlaceholder", "Search title or target")} />
          <SegmentedControl<Status>
            options={[
              { value: "PENDING", label: t("mobile.admin.petitionsFilterPending", "Pending") },
              { value: "APPROVED", label: t("mobile.admin.petitionsFilterLive", "Live") },
              { value: "REJECTED", label: t("mobile.admin.petitionsFilterRejected", "Rejected") },
              { value: "CLOSED", label: t("mobile.admin.petitionsFilterClosed", "Closed") },
              { value: "ALL", label: t("mobile.admin.petitionsFilterAll", "All") },
            ]}
            value={status}
            onChange={setStatus}
            color={a.strong}
          />
        </View>
      }
      data={items}
      keyExtractor={(x) => x.id}
      renderItem={({ item }) => (
        <AdminRow
          title={item.title}
          subtitle={t("mobile.admin.petitionsTo", "To: {target}", { target: item.target })}
          status={item.status}
          pills={
            <StatusPill
              label={
                item.goal
                  ? t("mobile.admin.petitionsSignedOfGoal", "{count}/{goal} signed", { count: t.number(item.signatureCount), goal: t.number(item.goal) })
                  : t("mobile.admin.petitionsSigned", "{count} signed", { count: t.number(item.signatureCount) })
              }
              color={a.color}
            />
          }
          meta={t("mobile.admin.petitionsByAgo", "By {name} · {when}", { name: item.creatorNameSnapshot, when: timeAgo(item.createdAt) })}
          emoji="📜"
          gradient={[a.color, a.deep]}
          onPress={() => router.push({ pathname: "/admin/petitions/[id]", params: { id: item.id } })}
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
            emoji={status === "PENDING" ? "✅" : "📜"}
            title={status === "PENDING" ? t("mobile.admin.petitionsEmptyPendingTitle", "Nothing waiting for review") : t("mobile.admin.petitionsEmptyTitle", "No petitions here")}
            message={t("mobile.admin.petitionsEmptyMessage", "Members start petitions from the app; only they can create them.")}
            color={a.color}
          />
        )
      }
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
