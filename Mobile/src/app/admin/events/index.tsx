import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, eventsAdmin, readableDateTime, useAdminQuery } from "@/features/admin";
import { useDebounced } from "@/features/places";
import { useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { EmptyState, ErrorView, LoadingView, Pager, PageList, SearchField, SegmentedControl, StatusPill } from "@/ui";
import type { AdminContent } from "@/types/api-types";

type Status = AdminContent.AdminEventStatus | "ALL";

export default function AdminEvents() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("events");
  const [status, setStatus] = useState<Status>("PENDING");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const query = useDebounced(q.trim(), 300);
  const list = useAdminQuery(adminKey("events", status, query, page), () => eventsAdmin.list({ status, q: query || undefined, page, perPage: 20 }));
  const d = list.data;

  return (
    <PageList
      area="events"
      title={t("mobile.admin.eventsTitle", "Events 📅")}
      subtitle={
        d
          ? t("mobile.admin.eventsSubtitleCounts", "{pending} waiting for review · {total} shown", { pending: t.number(d.pendingCount), total: t.number(d.total) })
          : t("mobile.admin.eventsSubtitle", "Calendar & RSVPs")
      }
      action={{ label: t("mobile.admin.eventsNew", "New"), icon: "add", onPress: () => router.push("/admin/events/new") }}
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField
            value={q}
            onChangeText={(v) => {
              setQ(v);
              setPage(1);
            }}
            label={t("mobile.admin.eventsSearch", "Search events")}
            placeholder={t("mobile.admin.eventsSearch", "Search events")}
          />
          <SegmentedControl<Status>
            options={[
              { value: "PENDING", label: t("mobile.admin.eventsFilterPending", "Pending"), count: d?.pendingCount },
              { value: "APPROVED", label: t("mobile.admin.eventsFilterLive", "Live") },
              { value: "REJECTED", label: t("mobile.admin.eventsFilterRejected", "Rejected") },
              { value: "CANCELLED", label: t("mobile.admin.eventsFilterCancelled", "Cancelled") },
              { value: "ALL", label: t("mobile.admin.eventsFilterAll", "All") },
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
          subtitle={t("mobile.admin.eventsRowSubtitle", "{date} · {where}", {
            date: readableDateTime(item.startsAt, item.timezone),
            where: item.isOnline ? t("mobile.admin.eventsOnline", "Online") : [item.venueName, item.city].filter(Boolean).join(", ") || t("mobile.admin.eventsInPerson", "In person"),
          })}
          status={item.status}
          pills={
            <>
              {item.category ? <StatusPill label={`${item.category.emoji ?? ""} ${item.category.name}`.trim()} color={a.color} /> : null}
              <StatusPill
                label={
                  item.capacity
                    ? t("mobile.admin.eventsGoingOfCapacity", "{count}/{capacity} going", { count: t.number(item.rsvpCount), capacity: t.number(item.capacity) })
                    : t("mobile.admin.eventsGoing", "{count} going", { count: t.number(item.rsvpCount) })
                }
                color={a.second}
              />
            </>
          }
          meta={
            item.rejectionReason
              ? t("mobile.admin.eventsRowMetaReason", "Host: {host} · Reason: {reason}", { host: item.hostNameSnapshot, reason: item.rejectionReason })
              : t("mobile.admin.eventsRowMeta", "Host: {host}", { host: item.hostNameSnapshot })
          }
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
            title={status === "PENDING" ? t("mobile.admin.eventsEmptyPendingTitle", "Nothing waiting for review") : t("mobile.admin.eventsEmptyTitle", "No events here")}
            message={
              status === "PENDING"
                ? t("mobile.admin.eventsEmptyPendingMessage", "Members' event submissions show up here.")
                : t("mobile.admin.eventsEmptyMessage", "Create an event for the community calendar.")
            }
            color={a.color}
            actionLabel={t("mobile.admin.eventsNewEvent", "New event")}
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
