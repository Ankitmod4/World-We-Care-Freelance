import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, petitionsAdmin, useAdminQuery } from "@/features/admin";
import { timeAgo } from "@/lib/utils/time-ago";
import { useArea, useTheme } from "@/theme";
import { EmptyState, ErrorView, LoadingView, PageList, SearchField, SegmentedControl, StatusPill } from "@/ui";
import type { AdminContent } from "@/types/api-types";

type Status = AdminContent.AdminPetitionStatus | "ALL";

export default function AdminPetitions() {
  const { spacing } = useTheme();
  const a = useArea("petitions");
  const [status, setStatus] = useState<Status>("PENDING");
  const [q, setQ] = useState("");
  const list = useAdminQuery(adminKey("petitions", status, q.trim()), () => petitionsAdmin.list({ status, q: q.trim() || undefined }));
  const items = list.data?.petitions ?? [];

  return (
    <PageList
      area="petitions"
      title="Petitions 📜"
      subtitle={list.data ? `${items.length} shown${items.length >= 200 ? " (first 200)" : ""}` : "Member petitions"}
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField value={q} onChangeText={setQ} label="Search petitions" placeholder="Search title or target" />
          <SegmentedControl<Status>
            options={[
              { value: "PENDING", label: "Pending" },
              { value: "APPROVED", label: "Live" },
              { value: "REJECTED", label: "Rejected" },
              { value: "CLOSED", label: "Closed" },
              { value: "ALL", label: "All" },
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
          subtitle={`To: ${item.target}`}
          status={item.status}
          pills={<StatusPill label={item.goal ? `${item.signatureCount}/${item.goal} signed` : `${item.signatureCount} signed`} color={a.color} />}
          meta={`By ${item.creatorNameSnapshot} · ${timeAgo(item.createdAt)}`}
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
            title={status === "PENDING" ? "Nothing waiting for review" : "No petitions here"}
            message="Members start petitions from the app; only they can create them."
            color={a.color}
          />
        )
      }
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
