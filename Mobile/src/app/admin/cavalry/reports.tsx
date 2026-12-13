/**
 * The Cavalry report queue (GET /api/admin/cavalry/reports,
 * POST /api/admin/cavalry/reports/[id]): members' reports on help requests
 * and incident reports, in the sections this admin moderates.
 */
import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import {
  adminKey,
  AID_REPORT_REASON,
  AID_STATUS,
  CAVALRY_SECTION,
  cavalryRequestsAdmin,
  humanize,
  statusColor,
  useAdminMutation,
  useAdminQuery,
} from "@/features/admin";
import { isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useStatusColors, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, LoadingView, Pager, PageList, promptText, SegmentedControl, StatusPill, toast } from "@/ui";
import type { Cavalry as Cv, ReportStatus } from "@/types/api-types";

type Report = Cv.AidAdminReportsResponse["items"][number];
type Outcome = Cv.AidReportAction["action"];

const REASON_MIN = 5;
const PER_PAGE = 20;

export default function CavalryReports() {
  const { colors, spacing } = useTheme();
  const sc = useStatusColors();
  const t = useT();
  const a = useArea("admin");
  const [status, setStatus] = useState<ReportStatus>("OPEN");
  const [page, setPage] = useState(1);
  const list = useAdminQuery(adminKey("cavalry-reports", status, page), () => cavalryRequestsAdmin.reports({ status, page, perPage: PER_PAGE }));
  const act = useAdminMutation(
    ({ id, b }: { id: string; b: Cv.AidReportAction }) =>
      cavalryRequestsAdmin
        .closeReport(id, b)
        .then(() => b.action)
        .catch((e: unknown) => {
          // Another moderator closed it first: show the queue as it is now.
          if (isApiError(e) && (e.status === 400 || e.status === 409)) void list.refetch();
          throw e;
        }),
    {
      success: (action) =>
        action === "takeDown"
          ? t("mobile.admin.cavalry.req.takenDownToast", "Taken down, and its reports are closed")
          : action === "dismiss"
            ? t("mobile.admin.cavalry.req.dismissedToast", "Report dismissed")
            : t("mobile.admin.cavalry.req.resolvedToast", "Report resolved"),
      invalidate: [["admin", "cavalry-reports"], ["admin", "cavalry-requests"], ["admin", "cavalry-request"], ["admin", "dashboard"]],
    },
  );
  const d = list.data;
  const pageCount = d ? Math.max(1, Math.ceil(d.total / Math.max(1, d.perPage))) : 1;

  const handle = async (r: Report, outcome: Outcome) => {
    let initial = "";
    for (;;) {
      const note = await promptText({
        title:
          outcome === "takeDown"
            ? t("mobile.admin.cavalry.req.reportTakeDownTitle", "Take the request down?")
            : outcome === "resolve"
              ? t("mobile.admin.cavalry.req.reportResolveTitle", "Resolve and leave it up?")
              : t("mobile.admin.cavalry.req.reportDismissTitle", "Dismiss this report?"),
        message:
          outcome === "takeDown"
            ? t("mobile.admin.cavalry.req.reportTakeDownMessage", "The author is told, with this reason. Every open report on it closes too.")
            : t("mobile.admin.cavalry.req.reportNoteMessage", "Note for the team (optional)."),
        confirmText:
          outcome === "takeDown"
            ? t("mobile.admin.cavalry.req.reportTakeDown", "Take down")
            : outcome === "resolve"
              ? t("mobile.admin.cavalry.req.reportResolve", "Resolve")
              : t("mobile.admin.cavalry.req.reportDismiss", "Dismiss"),
        required: outcome === "takeDown",
        destructive: outcome === "takeDown",
        multiline: true,
        maxLength: 2000,
        initial,
      });
      if (note === null) return;
      const v = note.trim();
      if (outcome === "takeDown" && v.length < REASON_MIN) {
        toast(t("mobile.admin.cavalry.req.reasonTooShort", "Write at least {min} characters. The author reads this.", { min: t.number(REASON_MIN) }), "error");
        initial = note;
        continue;
      }
      act.mutate({ id: r.id, b: { action: outcome, ...(v ? { reason: v } : {}) } });
      return;
    }
  };

  return (
    <PageList
      area="admin"
      title={t("mobile.admin.cavalry.req.reportsTitlePage", "Request reports")}
      subtitle={
        d
          ? status === "OPEN"
            ? t.plural("mobile.admin.cavalry.req.countOpen", d.total, { one: "{count} open report", other: "{count} open reports" })
            : status === "RESOLVED"
              ? t.plural("mobile.admin.cavalry.req.countResolved", d.total, { one: "{count} resolved report", other: "{count} resolved reports" })
              : t.plural("mobile.admin.cavalry.req.countDismissed", d.total, { one: "{count} dismissed report", other: "{count} dismissed reports" })
          : t("mobile.admin.cavalry.req.reportsSubtitle", "Reported help requests and incidents")
      }
      controls={
        <SegmentedControl<ReportStatus>
          options={[
            { value: "OPEN", label: t("mobile.admin.cavalry.req.filterOpen", "Open") },
            { value: "RESOLVED", label: t("mobile.admin.cavalry.req.filterResolved", "Resolved") },
            { value: "DISMISSED", label: t("mobile.admin.cavalry.req.filterDismissed", "Dismissed") },
          ]}
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          color={a.strong}
        />
      }
      data={d?.items ?? []}
      keyExtractor={(r) => r.id}
      renderItem={({ item: r }) => {
        const open = r.status === "OPEN";
        const rs = AID_STATUS[r.request.status];
        const sec = CAVALRY_SECTION[r.request.section];
        return (
          <Card>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
              <StatusPill label={t.msg(AID_REPORT_REASON[r.reason])} color={statusColors.danger} />
              <StatusPill emoji={sec.emoji} label={t.msg(sec.label)} color={sec.color} />
              <StatusPill label={t.msg(rs.label)} color={rs.color} />
              {!open ? <StatusPill label={humanize(r.status)} color={statusColor(r.status)} /> : null}
              <AppText variant="caption" tone="muted">
                {t("mobile.admin.cavalry.req.reportedBy", "{ago} · by {name}", { ago: timeAgo(r.createdAt), name: r.reporterName })}
              </AppText>
            </View>
            <AppText variant="label" numberOfLines={2} style={{ borderLeftWidth: 3, borderLeftColor: a.color, paddingLeft: spacing.sm }}>
              {r.request.title}
            </AppText>
            <AppText variant="caption" tone="muted">
              {t("mobile.admin.cavalry.req.postedBy", "Posted by {name}", { name: r.request.authorNameSnapshot })}
            </AppText>
            {r.notes ? <AppText tone="muted">{t("mobile.admin.cavalry.req.reporterNote", "Reporter: “{note}”", { note: r.notes })}</AppText> : null}
            {!open && r.resolution ? (
              <AppText variant="caption" tone="muted">
                {r.resolution}
              </AppText>
            ) : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
              <Button
                title={t("mobile.admin.cavalry.req.openRequest", "Open request")}
                icon="open-in-new"
                variant="ghost"
                size="sm"
                color={a.text}
                onPress={() => router.push({ pathname: "/admin/cavalry/[id]", params: { id: r.request.id } })}
              />
              {open ? (
                <>
                  {r.request.status !== "REMOVED" ? (
                    <Button
                      title={t("mobile.admin.cavalry.req.reportTakeDown", "Take down")}
                      icon="remove-circle-outline"
                      variant="danger"
                      size="sm"
                      disabled={act.isPending}
                      onPress={() => void handle(r, "takeDown")}
                    />
                  ) : null}
                  <Button
                    title={t("mobile.admin.cavalry.req.reportResolve", "Resolve")}
                    icon="check"
                    variant="tonal"
                    size="sm"
                    color={sc.fill.success}
                    textColor={sc.text.success}
                    disabled={act.isPending}
                    onPress={() => void handle(r, "resolve")}
                    accessibilityLabel={t("mobile.admin.cavalry.req.reportResolveA11y", "Resolve and leave it up")}
                  />
                  <Button
                    title={t("mobile.admin.cavalry.req.reportDismiss", "Dismiss")}
                    icon="close"
                    variant="ghost"
                    size="sm"
                    color={colors.textMuted}
                    disabled={act.isPending}
                    onPress={() => void handle(r, "dismiss")}
                  />
                </>
              ) : null}
            </View>
          </Card>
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
            emoji="🕊️"
            title={status === "OPEN" ? t("mobile.admin.cavalry.req.reportsEmptyOpen", "No open reports") : t("mobile.admin.cavalry.req.reportsEmptyOther", "Nothing here")}
            message={t("mobile.admin.cavalry.req.reportsEmptyMessage", "When members report a help request or an incident, it shows up here.")}
            color={a.color}
          />
        )
      }
      ListFooterComponent={d ? <Pager page={d.page} pageCount={pageCount} total={d.total} onPage={setPage} color={a.color} /> : undefined}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
