import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { adminKey, humanize, placesAdmin, statusColor, useAdminMutation, useAdminQuery } from "@/features/admin";
import { PLACE_REPORT_KINDS } from "@/features/admin/utils/place-types";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, LoadingView, PageList, promptText, SegmentedControl, StatusPill } from "@/ui";
import type { AdminContent } from "@/types/api-types";

type Status = AdminContent.AdminPlaceReportStatus | "ALL";

export default function PlaceReports() {
  const { colors, spacing } = useTheme();
  const a = useArea("places");
  const [status, setStatus] = useState<Status>("OPEN");
  const list = useAdminQuery(adminKey("place-reports", status), () => placesAdmin.reports(status));
  const act = useAdminMutation(({ id, b }: { id: string; b: AdminContent.AdminPlaceReportActionRequest }) => placesAdmin.reportAction(id, b), {
    success: (r) => (r.status === "RESOLVED" ? "Marked resolved ✅" : "Report dismissed."),
    invalidate: [["admin", "place-reports"]],
  });

  const handle = async (r: AdminContent.AdminPlaceReport, action: "resolve" | "dismiss") => {
    const note = await promptText({
      title: action === "resolve" ? "What did you change?" : "Why dismiss it?",
      message: "Saved on the report for the team (the reporter isn't notified).",
      confirmText: action === "resolve" ? "Resolve" : "Dismiss",
    });
    if (note !== null) act.mutate({ id: r.id, b: { action, resolution: note || undefined } });
  };

  return (
    <PageList
      area="danger"
      title="Place reports 🚩"
      subtitle={list.data ? `${list.data.open} open` : "What members flagged"}
      controls={
        <SegmentedControl<Status>
          options={[
            { value: "OPEN", label: "Open", count: list.data?.open },
            { value: "RESOLVED", label: "Resolved" },
            { value: "DISMISSED", label: "Dismissed" },
            { value: "ALL", label: "All" },
          ]}
          value={status}
          onChange={setStatus}
          color={statusColors.danger}
        />
      }
      data={list.data?.reports ?? []}
      keyExtractor={(r) => r.id}
      renderItem={({ item: r }) => (
        <Card>
          <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center", flexWrap: "wrap" }}>
            <StatusPill label={humanize(r.status)} color={statusColor(r.status)} />
            <StatusPill label={PLACE_REPORT_KINDS[r.kind]} color={statusColors.danger} />
            <AppText variant="caption" tone="muted">
              {timeAgo(r.createdAt)}
              {r.reporterSnapshot ? ` · by ${r.reporterSnapshot}` : ""}
            </AppText>
          </View>
          <AppText variant="cardTitle">
            {r.place.name}
            {r.place.city ? ` · ${r.place.city}` : ""}
          </AppText>
          {r.notes ? <AppText tone="muted">“{r.notes}”</AppText> : null}
          {r.resolution ? (
            <AppText variant="caption" tone="muted">
              Outcome: {r.resolution}
            </AppText>
          ) : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
            <Button title="Open place" icon="edit-location-alt" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => router.push({ pathname: "/admin/places/[id]", params: { id: r.place.id } })} />
            {r.status === "OPEN" ? (
              <>
                <Button title="Resolve" icon="check" variant="tonal" size="sm" color={statusColors.success} disabled={act.isPending} onPress={() => void handle(r, "resolve")} />
                <Button title="Dismiss" icon="close" variant="ghost" size="sm" color={colors.textMuted} disabled={act.isPending} onPress={() => void handle(r, "dismiss")} />
              </>
            ) : null}
          </View>
        </Card>
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={
        list.isPending ? (
          <LoadingView />
        ) : list.isError ? (
          <ErrorView error={list.error} onRetry={() => list.refetch()} />
        ) : (
          <EmptyState emoji="🕊️" title={status === "OPEN" ? "No open reports" : "Nothing here"} message="When members flag a listing, it shows up here." color={a.color} />
        )
      }
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
