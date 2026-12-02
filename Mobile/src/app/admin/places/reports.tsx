import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { adminKey, humanize, placesAdmin, statusColor, useAdminMutation, useAdminQuery } from "@/features/admin";
import { PLACE_REPORT_KINDS } from "@/features/admin/utils/place-types";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, LoadingView, PageList, promptText, SegmentedControl, StatusPill } from "@/ui";
import type { AdminContent } from "@/types/api-types";

type Status = AdminContent.AdminPlaceReportStatus | "ALL";

export default function PlaceReports() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const a = useArea("places");
  const [status, setStatus] = useState<Status>("OPEN");
  const list = useAdminQuery(adminKey("place-reports", status), () => placesAdmin.reports(status));
  const act = useAdminMutation(({ id, b }: { id: string; b: AdminContent.AdminPlaceReportActionRequest }) => placesAdmin.reportAction(id, b), {
    success: (r) => (r.status === "RESOLVED" ? t("mobile.admin.placesReportResolvedToast", "Marked resolved ✅") : t("mobile.admin.placesReportDismissedToast", "Report dismissed.")),
    invalidate: [["admin", "place-reports"]],
  });

  const handle = async (r: AdminContent.AdminPlaceReport, action: "resolve" | "dismiss") => {
    const note = await promptText({
      maxLength: 2000,
      title: action === "resolve" ? t("mobile.admin.placesReportResolveTitle", "What did you change?") : t("mobile.admin.placesReportDismissTitle", "Why dismiss it?"),
      message: t("mobile.admin.placesReportNoteMessage", "Saved on the report for the team (the reporter isn't notified)."),
      confirmText: action === "resolve" ? t("mobile.admin.placesReportResolve", "Resolve") : t("mobile.admin.placesReportDismiss", "Dismiss"),
    });
    if (note !== null) act.mutate({ id: r.id, b: { action, resolution: note ? note.slice(0, 2000) : undefined } });
  };

  return (
    <PageList
      area="danger"
      title={t("mobile.admin.placesReportsTitle", "Place reports 🚩")}
      subtitle={list.data ? t("mobile.admin.placesReportsOpenCount", "{count} open", { count: t.number(list.data.open) }) : t("mobile.admin.placesReportsSubtitle", "What members flagged")}
      controls={
        <SegmentedControl<Status>
          options={[
            { value: "OPEN", label: t("mobile.admin.placesReportsFilterOpen", "Open"), count: list.data?.open },
            { value: "RESOLVED", label: t("mobile.admin.placesReportsFilterResolved", "Resolved") },
            { value: "DISMISSED", label: t("mobile.admin.placesReportsFilterDismissed", "Dismissed") },
            { value: "ALL", label: t("mobile.admin.placesReportsFilterAll", "All") },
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
            <StatusPill label={t.msg(PLACE_REPORT_KINDS[r.kind])} color={statusColors.danger} />
            <AppText variant="caption" tone="muted">
              {timeAgo(r.createdAt)}
              {r.reporterSnapshot ? t("mobile.admin.placesReportBy", " · by {name}", { name: r.reporterSnapshot }) : ""}
            </AppText>
          </View>
          <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center", flexWrap: "wrap" }}>
            <AppText variant="cardTitle" style={{ flexShrink: 1 }}>
              {r.place.name}
              {r.place.city ? ` · ${r.place.city}` : ""}
            </AppText>
            <StatusPill label={t("mobile.admin.placesReportPlaceStatus", "Place: {status}", { status: humanize(r.place.status) })} color={statusColor(r.place.status)} />
          </View>
          {r.notes ? <AppText tone="muted">“{r.notes}”</AppText> : null}
          {r.resolution ? (
            <AppText variant="caption" tone="muted">
              {t("mobile.admin.placesReportOutcome", "Outcome: {resolution}", { resolution: r.resolution })}
            </AppText>
          ) : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
            <Button
              title={t("mobile.admin.placesReportOpenPlace", "Open place")}
              icon="edit-location-alt" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => router.push({ pathname: "/admin/places/[id]", params: { id: r.place.id } })} />
            {r.status === "OPEN" ? (
              <>
                <Button title={t("mobile.admin.placesReportResolve", "Resolve")} icon="check" variant="tonal" size="sm" color={statusColors.success} disabled={act.isPending} onPress={() => void handle(r, "resolve")} />
                <Button title={t("mobile.admin.placesReportDismiss", "Dismiss")} icon="close" variant="ghost" size="sm" color={colors.textMuted} disabled={act.isPending} onPress={() => void handle(r, "dismiss")} />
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
          <EmptyState
            emoji="🕊️"
            title={status === "OPEN" ? t("mobile.admin.placesReportsEmptyOpen", "No open reports") : t("mobile.admin.placesReportsNothingHere", "Nothing here")}
            message={t("mobile.admin.placesReportsEmptyMessage", "When members flag a listing, it shows up here.")}
            color={a.color}
          />
        )
      }
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
