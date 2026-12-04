import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, placesAdmin, useAdminQuery } from "@/features/admin";
import { PLACE_TYPES, placeTypeMeta } from "@/features/admin/utils/place-types";
import { useDebounced } from "@/features/places";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { Button, EmptyState, ErrorView, LoadingView, Pager, PageList, SearchField, SegmentedControl, SelectField, StatusPill } from "@/ui";
import type { AdminContent } from "@/types/api-types";

type Status = AdminContent.AdminPlaceStatus | "ALL";
type TypeFilter = AdminContent.AdminPlaceType | "ALL";

export default function AdminPlaces() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("places");
  const [status, setStatus] = useState<Status>("PENDING");
  const [type, setType] = useState<TypeFilter>("ALL");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const query = useDebounced(q.trim(), 300);
  const list = useAdminQuery(adminKey("places", status, type, query, page), () => placesAdmin.list({ status, type, q: query || undefined, page, perPage: 20 }));
  const d = list.data;

  return (
    <PageList
      area="places"
      title={t("mobile.admin.placesTitle", "Places")}
      subtitle={
        d
          ? t("mobile.admin.placesSubtitleCounts", "{pending} waiting for review · {total} shown", { pending: t.number(d.pending), total: t.number(d.total) })
          : t("mobile.admin.placesSubtitle", "Support directory")
      }
      action={{ label: t("mobile.admin.placesNew", "New"), icon: "add", onPress: () => router.push("/admin/places/new") }}
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField
            value={q}
            onChangeText={(v) => {
              setQ(v);
              setPage(1);
            }}
            label={t("mobile.admin.placesSearchLabel", "Search places")}
            placeholder={t("mobile.admin.placesSearchPlaceholder", "Search name, city, address")}
          />
          <SegmentedControl<Status>
            options={[
              { value: "PENDING", label: t("mobile.admin.placesFilterPending", "Pending"), count: d?.pending },
              { value: "APPROVED", label: t("mobile.admin.placesFilterLive", "Live") },
              { value: "REJECTED", label: t("mobile.admin.placesFilterRejected", "Rejected") },
              { value: "CLOSED", label: t("mobile.admin.placesFilterClosed", "Closed") },
              { value: "ALL", label: t("mobile.admin.placesFilterAll", "All") },
            ]}
            value={status}
            onChange={(s) => { setStatus(s); setPage(1); }}
            color={a.strong}
          />
          <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-end" }}>
            <View style={{ flex: 1 }}>
              <SelectField<TypeFilter>
                label={t("mobile.admin.placesType", "Type")}
                value={type}
                options={[{ value: "ALL", label: t("mobile.admin.placesAllTypes", "All types"), emoji: "🗂️" }, ...PLACE_TYPES.map((x) => ({ ...x, label: t.msg(x.label) }))]}
                onChange={(v) => {
                  setType(v);
                  setPage(1);
                }}
              />
            </View>
            <Button title={t("mobile.admin.placesReports", "Reports")} icon="flag" variant="secondary" color={a.color} onPress={() => router.push("/admin/places/reports")} />
          </View>
        </View>
      }
      data={d?.items ?? []}
      keyExtractor={(x) => x.id}
      renderItem={({ item }) => {
        const pt = placeTypeMeta(item.type);
        return (
          <AdminRow
            title={item.name}
            subtitle={[item.addressLine, item.city].filter(Boolean).join(", ") || t("mobile.admin.placesNoAddress", "No address")}
            status={item.status}
            pills={
              <>
                <StatusPill emoji={pt.emoji} label={t.msg(pt.label)} color={a.color} />
                {item.isDonor ? <StatusPill emoji="🎁" label={t("mobile.admin.placesDonorPill", "Donor")} color={a.second} /> : null}
                {item.geocodeError || item.latitude === null ? <StatusPill label={t("mobile.admin.placesNotOnMap", "Not on map")} color={statusColors.warning} /> : null}
              </>
            }
            meta={[
              item.submitterSnapshot ? t("mobile.admin.placesSubmittedBy", "Submitted by {name}", { name: item.submitterSnapshot }) : null,
              t("mobile.admin.placesSaves", "{count} saves", { count: t.number(item.saveCount) }),
              t("mobile.admin.placesUpdatedAgo", "updated {ago}", { ago: timeAgo(item.updatedAt) }),
            ]
              .filter(Boolean)
              .join(" · ")}
            imageUrl={item.coverUrl}
            emoji={pt.emoji}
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
            title={
              status === "PENDING"
                ? t("mobile.admin.placesEmptyPendingTitle", "Nothing waiting for review")
                : q.trim()
                  ? t("mobile.admin.placesNoMatch", "Nothing for “{query}”", { query: q.trim() })
                  : t("mobile.admin.placesEmptyTitle", "No places here")
            }
            message={t("mobile.admin.placesEmptyMessage", "Add a place to the support directory.")}
            color={a.color}
            actionLabel={t("mobile.admin.placesNewPlace", "New place")}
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
