import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, placesAdmin, useAdminQuery } from "@/features/admin";
import { PLACE_TYPES, placeTypeMeta } from "@/features/admin/utils/place-types";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { Button, EmptyState, ErrorView, LoadingView, Pager, PageList, SearchField, SegmentedControl, SelectField, StatusPill } from "@/ui";
import type { AdminContent } from "@/types/api-types";

type Status = AdminContent.AdminPlaceStatus | "ALL";
type TypeFilter = AdminContent.AdminPlaceType | "ALL";

export default function AdminPlaces() {
  const { spacing } = useTheme();
  const a = useArea("places");
  const [status, setStatus] = useState<Status>("PENDING");
  const [type, setType] = useState<TypeFilter>("ALL");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const list = useAdminQuery(adminKey("places", status, type, q.trim(), page), () => placesAdmin.list({ status, type, q: q.trim() || undefined, page, perPage: 20 }));
  const d = list.data;

  return (
    <PageList
      area="places"
      title="Places 📍"
      subtitle={d ? `${d.pending} waiting for review · ${d.total} shown` : "Support directory"}
      action={{ label: "New", icon: "add", onPress: () => router.push("/admin/places/new") }}
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField value={q} onChangeText={(t) => { setQ(t); setPage(1); }} label="Search places" placeholder="Search name, city, address" />
          <SegmentedControl<Status>
            options={[
              { value: "PENDING", label: "Pending", count: d?.pending },
              { value: "APPROVED", label: "Live" },
              { value: "REJECTED", label: "Rejected" },
              { value: "CLOSED", label: "Closed" },
              { value: "ALL", label: "All" },
            ]}
            value={status}
            onChange={(s) => { setStatus(s); setPage(1); }}
            color={a.strong}
          />
          <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-end" }}>
            <View style={{ flex: 1 }}>
              <SelectField<TypeFilter>
                label="Type"
                value={type}
                options={[{ value: "ALL", label: "All types", emoji: "🗂️" }, ...PLACE_TYPES]}
                onChange={(t) => { setType(t); setPage(1); }}
              />
            </View>
            <Button title="Reports" icon="flag" variant="secondary" color={a.color} onPress={() => router.push("/admin/places/reports")} />
          </View>
        </View>
      }
      data={d?.items ?? []}
      keyExtractor={(x) => x.id}
      renderItem={({ item }) => {
        const t = placeTypeMeta(item.type);
        return (
          <AdminRow
            title={item.name}
            subtitle={[item.addressLine, item.city].filter(Boolean).join(", ") || "No address"}
            status={item.status}
            pills={
              <>
                <StatusPill label={`${t.emoji} ${t.label}`} color={a.color} />
                {item.isDonor ? <StatusPill label="🎁 Donor" color={a.second} /> : null}
                {item.geocodeError || item.latitude === null ? <StatusPill label="Not on map" color={statusColors.warning} /> : null}
              </>
            }
            meta={[item.submitterSnapshot ? `Submitted by ${item.submitterSnapshot}` : null, `${item.saveCount} saves`, `updated ${timeAgo(item.updatedAt)}`].filter(Boolean).join(" · ")}
            imageUrl={item.coverUrl}
            emoji={t.emoji}
            gradient={[a.color, a.deep]}
            onPress={() => router.push({ pathname: "/admin/places/[id]", params: { id: item.id } })}
          />
        );
      }}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={
        list.isPending ? (
          <LoadingView />
        ) : list.isError ? (
          <ErrorView error={list.error} onRetry={() => list.refetch()} />
        ) : (
          <EmptyState
            emoji={status === "PENDING" ? "✅" : "📍"}
            title={status === "PENDING" ? "Nothing waiting for review" : q.trim() ? `Nothing for “${q.trim()}”` : "No places here"}
            message="Add a place to the support directory."
            color={a.color}
            actionLabel="New place"
            onAction={() => router.push("/admin/places/new")}
          />
        )
      }
      ListFooterComponent={d ? <Pager page={d.page} pageCount={d.pageCount} total={d.total} onPage={setPage} color={a.color} /> : undefined}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
