import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, eventsAdmin, readableDateTime, useAdminQuery } from "@/features/admin";
import { useArea, useTheme } from "@/theme";
import { EmptyState, ErrorView, LoadingView, Pager, PageList, SearchField, SegmentedControl, StatusPill } from "@/ui";
import type { AdminContent } from "@/types/api-types";

type Status = AdminContent.AdminEventStatus | "ALL";

export default function AdminEvents() {
  const { spacing } = useTheme();
  const a = useArea("events");
  const [status, setStatus] = useState<Status>("PENDING");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const list = useAdminQuery(adminKey("events", status, q.trim(), page), () => eventsAdmin.list({ status, q: q.trim() || undefined, page, perPage: 20 }));
  const d = list.data;

  return (
    <PageList
      area="events"
      title="Events 📅"
      subtitle={d ? `${d.pendingCount} waiting for review · ${d.total} shown` : "Calendar & RSVPs"}
      action={{ label: "New", icon: "add", onPress: () => router.push("/admin/events/new") }}
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField value={q} onChangeText={(t) => { setQ(t); setPage(1); }} label="Search events" placeholder="Search events" />
          <SegmentedControl<Status>
            options={[
              { value: "PENDING", label: "Pending", count: d?.pendingCount },
              { value: "APPROVED", label: "Live" },
              { value: "REJECTED", label: "Rejected" },
              { value: "CANCELLED", label: "Cancelled" },
              { value: "ALL", label: "All" },
            ]}
            value={status}
            onChange={(s) => { setStatus(s); setPage(1); }}
            color={a.strong}
          />
        </View>
      }
      data={d?.events ?? []}
      keyExtractor={(x) => x.id}
      renderItem={({ item }) => (
        <AdminRow
          title={item.title}
          subtitle={`${readableDateTime(item.startsAt, item.timezone)} · ${item.isOnline ? "Online" : [item.venueName, item.city].filter(Boolean).join(", ") || "In person"}`}
          status={item.status}
          pills={
            <>
              {item.category ? <StatusPill label={`${item.category.emoji ?? ""} ${item.category.name}`.trim()} color={a.color} /> : null}
              <StatusPill label={item.capacity ? `${item.rsvpCount}/${item.capacity} going` : `${item.rsvpCount} going`} color={a.second} />
            </>
          }
          meta={`Host: ${item.hostNameSnapshot}${item.rejectionReason ? ` · Reason: ${item.rejectionReason}` : ""}`}
          imageUrl={item.coverUrl}
          emoji={item.category?.emoji ?? "📅"}
          gradient={[a.color, a.deep]}
          onPress={() => router.push({ pathname: "/admin/events/[id]", params: { id: item.id } })}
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
            emoji={status === "PENDING" ? "✅" : "📅"}
            title={status === "PENDING" ? "Nothing waiting for review" : "No events here"}
            message={status === "PENDING" ? "Members' event submissions show up here." : "Create an event for the community calendar."}
            color={a.color}
            actionLabel="New event"
            onAction={() => router.push("/admin/events/new")}
          />
        )
      }
      ListFooterComponent={d ? <Pager page={d.page} pageCount={d.pageCount} total={d.total} onPage={setPage} color={a.color} /> : undefined}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
