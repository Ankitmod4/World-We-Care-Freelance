/**
 * The Confession Wall report queue (GET /api/admin/confessions/reports,
 * POST /api/admin/confessions/reports/[id]). Kept apart from the shared
 * comment-report queue: only confessions.moderate handles these.
 */
import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { adminKey, confessionsAdmin, humanize, REPORT_TARGET, REPORT_TARGET_STATE, statusColor, useAdminCan, useAdminMutation, useAdminQuery } from "@/features/admin";
import { chooseAction } from "@/lib/utils/confirm";
import { isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useStatusColors, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, Icon, LoadingView, Pager, PageList, promptText, SegmentedControl, StatusPill, toast } from "@/ui";
import type { Confessions as C, ReportStatus } from "@/types/api-types";

type Outcome = "takeDown" | "resolve" | "dismiss";

export default function ConfessionReports() {
  const { colors, spacing } = useTheme();
  const sc = useStatusColors();
  const t = useT();
  const a = useArea("admin");
  const [status, setStatus] = useState<ReportStatus>("OPEN");
  const [page, setPage] = useState(1);
  const list = useAdminQuery(adminKey("confession-reports", status, page), () => confessionsAdmin.reports({ status, page, perPage: 20 }));
  const act = useAdminMutation(
    ({ id, b }: { id: string; b: C.CloseReportRequest }) =>
      confessionsAdmin.closeReport(id, b).catch((e: unknown) => {
        // Another moderator closed it first: show the queue as it is now.
        if (isApiError(e) && e.status === 409) void list.refetch();
        throw e;
      }),
    {
      success: (r) =>
        r.takenDown
          ? t("mobile.admin.confess.takenDownToast", "Taken down, and the report is resolved")
          : r.status === "DISMISSED"
            ? t("mobile.admin.confess.dismissedToast", "Report dismissed")
            : t("mobile.admin.confess.resolvedToast", "Report resolved"),
      invalidate: [["admin", "confession-reports"], ["admin", "confessions"], ["admin", "confession"], ["admin", "dashboard"]],
    },
  );
  const d = list.data;
  const counts = d?.counts;

  // Its author deleted it, so its page is gone: block from here. The
  // server finds the author through the report.
  const block = useAdminMutation((b: C.BlockRequest) => confessionsAdmin.block(b), {
    success: () => t("mobile.admin.confess.blockedToast", "Blocked from the Confession Wall"),
    invalidate: [["admin", "confession-reports"], ["admin", "confession"]],
  });
  const canSuspend = useAdminCan("suspendMembers");
  const suspend = useAdminMutation((b: C.SuspendRequest) => confessionsAdmin.suspendAuthor(b), {
    success: () => t("mobile.admin.confess.suspendedToast", "The author is suspended"),
    invalidate: [["admin", "confession-reports"], ["admin", "confession"]],
  });
  const suspendAuthor = async (r: C.Report) => {
    const days = await chooseAction({
      title: t("mobile.admin.confess.suspendTitle", "Suspend the author?"),
      message: t("mobile.admin.confess.suspendMessage", "Their whole account: they can't sign in until it ends. You won't see who they are. They're told, with your reason, and can appeal."),
      choices: [
        { value: "7", label: t("mobile.admin.confess.days7", "7 days") },
        { value: "30", label: t("mobile.admin.confess.days30", "30 days") },
        { value: "90", label: t("mobile.admin.confess.days90", "90 days") },
      ],
    });
    if (!days) return;
    const reason = await promptText({
      title: t("mobile.admin.confess.suspendReasonTitle", "Why?"),
      message: t("mobile.admin.confess.suspendReasonMessage", "The author reads this."),
      confirmText: t("mobile.admin.confess.suspend", "Suspend"),
      required: true,
      destructive: true,
      multiline: true,
      maxLength: 2000,
    });
    if (reason === null) return;
    if (reason.trim().length < 5) {
      toast(t("mobile.admin.confess.reasonTooShort", "Write at least {min} characters. The author reads this.", { min: t.number(5) }), "error");
      return;
    }
    suspend.mutate({ targetType: r.targetType, targetId: r.targetId, days: Number(days), reason: reason.trim() });
  };

  const blockAuthor = async (r: C.Report) => {
    const reason = await promptText({
      title: t("mobile.admin.confess.blockTitle", "Block the author from the wall?"),
      message: t("mobile.admin.confess.blockMessage", "They won't be able to post or comment on the Confession Wall. They're told, with this reason. You won't see who they are."),
      confirmText: t("mobile.admin.confess.block", "Block"),
      required: true,
      destructive: true,
      multiline: true,
      maxLength: 2000,
    });
    if (reason === null) return;
    if (reason.trim().length < 5) {
      toast(t("mobile.admin.confess.reasonTooShort", "Write at least {min} characters. The author reads this.", { min: t.number(5) }), "error");
      return;
    }
    block.mutate({ targetType: r.targetType, targetId: r.targetId, blocked: true, reason: reason.trim() });
  };

  const handle = async (r: C.Report, outcome: Outcome) => {
    const note = await promptText({
      title:
        outcome === "takeDown"
          ? r.targetType === "COMMENT"
            ? t("mobile.admin.confess.reportTakeDownCommentTitle", "Remove the comment and resolve?")
            : t("mobile.admin.confess.reportTakeDownTitle", "Take it down and resolve?")
          : outcome === "resolve"
            ? t("mobile.admin.confess.reportResolveTitle", "Resolve and leave it up?")
            : t("mobile.admin.confess.reportDismissTitle", "Dismiss this report?"),
      message:
        outcome === "takeDown"
          ? t("mobile.admin.confess.reportTakeDownMessage", "This note becomes the reason for taking it down (optional). Every other open report on it closes too.")
          : t("mobile.admin.confess.reportNoteMessage", "Note for the team (optional)."),
      confirmText:
        outcome === "takeDown"
          ? t("mobile.admin.confess.reportTakeDown", "Resolve & take down")
          : outcome === "resolve"
            ? t("mobile.admin.confess.reportResolve", "Resolve")
            : t("mobile.admin.confess.reportDismiss", "Dismiss"),
      destructive: outcome === "takeDown",
      multiline: true,
      maxLength: 2000,
    });
    if (note === null) return;
    act.mutate({
      id: r.id,
      b: { action: outcome === "dismiss" ? "dismiss" : "resolve", ...(outcome === "takeDown" ? { takeDown: true } : {}), ...(note.trim() ? { resolution: note.trim() } : {}) },
    });
  };

  const withCount = (s: ReportStatus, label: string) => (counts ? t("mobile.admin.confess.filterWithCount", "{label} · {count}", { label, count: t.number(counts[s]) }) : label);

  return (
    <PageList
      area="admin"
      title={t("mobile.admin.confess.reportsTitlePage", "Confession reports")}
      subtitle={
        d
          ? status === "OPEN"
            ? t.plural("mobile.admin.confess.countOpen", d.total, { one: "{count} open report", other: "{count} open reports" })
            : status === "RESOLVED"
              ? t.plural("mobile.admin.confess.countResolved", d.total, { one: "{count} resolved report", other: "{count} resolved reports" })
              : t.plural("mobile.admin.confess.countDismissed", d.total, { one: "{count} dismissed report", other: "{count} dismissed reports" })
          : t("mobile.admin.confess.reportsSubtitle", "Reported confessions and comments")
      }
      controls={
        <SegmentedControl<ReportStatus>
          options={[
            { value: "OPEN", label: withCount("OPEN", t("mobile.admin.confess.filterOpen", "Open")) },
            { value: "RESOLVED", label: withCount("RESOLVED", t("mobile.admin.confess.filterResolved", "Resolved")) },
            { value: "DISMISSED", label: withCount("DISMISSED", t("mobile.admin.confess.filterDismissed", "Dismissed")) },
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
        const urgent = open && r.reason === "SELF_HARM";
        const ts = REPORT_TARGET_STATE[r.targetState];
        // A deleted confession has nothing to open; a deleted comment still has its confession.
        const canOpen = !(r.targetType === "CONFESSION" && r.targetState === "DELETED");
        return (
          <Card color={urgent ? sc.fill.danger : undefined} tinted={urgent}>
            {urgent ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
                <Icon name="sos" size={18} color={sc.text.danger} />
                <AppText variant="label" style={{ color: sc.text.danger }}>
                  {t("mobile.admin.confess.selfHarmWarning", "Possible self-harm — check on this first")}
                </AppText>
              </View>
            ) : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
              <StatusPill label={humanize(r.reason)} color={statusColors.danger} />
              <StatusPill label={t.msg(REPORT_TARGET[r.targetType])} color={a.color} />
              <StatusPill label={t.msg(ts.label)} color={ts.color} />
              {!open ? <StatusPill label={humanize(r.status)} color={statusColor(r.status)} /> : null}
              <AppText variant="caption" tone="muted">
                {r.reporterName
                  ? t("mobile.admin.confess.reportedBy", "{ago} · by {name}", { ago: timeAgo(r.createdAt), name: r.reporterName })
                  : t("mobile.admin.confess.reportedByMember", "{ago} · by a member", { ago: timeAgo(r.createdAt) })}
              </AppText>
            </View>
            <AppText variant="caption" tone="muted">
              {r.isAnonymous
                ? t("mobile.admin.confess.snapshotAnonymous", "Posted anonymously. The words when it was reported:")
                : t("mobile.admin.confess.snapshot", "The words when it was reported:")}
            </AppText>
            <AppText selectable numberOfLines={8} style={{ borderLeftWidth: 3, borderLeftColor: a.color, paddingLeft: spacing.sm }}>
              {r.snapshot}
            </AppText>
            {r.notes ? <AppText tone="muted">{t("mobile.admin.confess.reporterNote", "Reporter: “{note}”", { note: r.notes })}</AppText> : null}
            {r.authorHistory ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
                {r.authorHistory.removedConfessions + r.authorHistory.removedComments + r.authorHistory.upheldReports >= 3 ? (
                  <StatusPill label={t("mobile.admin.confess.repeatOffender", "Repeat offender")} color={statusColors.danger} />
                ) : null}
                <AppText variant="caption" tone="muted" style={{ flexShrink: 1 }}>
                  {t("mobile.admin.confess.authorHistory", "Before: {confessions} confessions and {comments} comments taken down, {reports} reports upheld.", {
                    confessions: t.number(r.authorHistory.removedConfessions),
                    comments: t.number(r.authorHistory.removedComments),
                    reports: t.number(r.authorHistory.upheldReports),
                  })}
                  {r.authorHistory.blocked ? ` ${t("mobile.admin.confess.authorBlocked", "Blocked from the wall.")}` : ""}
                  {r.authorHistory.suspended ? ` ${t("mobile.admin.confess.authorSuspended", "Suspended now.")}` : ""}
                </AppText>
              </View>
            ) : null}
            {!open && (r.resolution || r.resolvedByName) ? (
              <AppText variant="caption" tone="muted">
                {r.resolution
                  ? t("mobile.admin.confess.resolution", "{name}: {resolution}", { name: r.resolvedByName ?? t("mobile.admin.confess.aModerator", "A moderator"), resolution: r.resolution })
                  : t("mobile.admin.confess.closedBy", "Closed by {name} {ago}", { name: r.resolvedByName ?? "", ago: r.resolvedAt ? timeAgo(r.resolvedAt) : "" })}
              </AppText>
            ) : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
              {canOpen ? (
                <Button
                  title={t("mobile.admin.confess.openConfession", "Open confession")}
                  icon="open-in-new"
                  variant="ghost"
                  size="sm"
                  color={a.text}
                  onPress={() => router.push({ pathname: "/admin/confessions/[id]", params: { id: r.confessionId } })}
                />
              ) : null}
              {open ? (
                <>
                  {r.targetState === "LIVE" ? (
                    <Button
                      title={t("mobile.admin.confess.reportTakeDown", "Resolve & take down")}
                      icon="remove-circle-outline"
                      variant="danger"
                      size="sm"
                      disabled={act.isPending}
                      onPress={() => void handle(r, "takeDown")}
                    />
                  ) : null}
                  <Button
                    title={t("mobile.admin.confess.reportResolve", "Resolve")}
                    icon="check"
                    variant="tonal"
                    size="sm"
                    color={sc.fill.success}
                    textColor={sc.text.success}
                    disabled={act.isPending}
                    onPress={() => void handle(r, "resolve")}
                    accessibilityLabel={t("mobile.admin.confess.reportResolveA11y", "Resolve and leave it up")}
                  />
                  <Button
                    title={t("mobile.admin.confess.reportDismiss", "Dismiss")}
                    icon="close"
                    variant="ghost"
                    size="sm"
                    color={colors.textMuted}
                    disabled={act.isPending}
                    onPress={() => void handle(r, "dismiss")}
                  />
                  {r.targetState === "DELETED" ? (
                    <Button
                      title={t("mobile.admin.confess.blockAuthorShort", "Block the author")}
                      icon="block"
                      variant="danger"
                      size="sm"
                      disabled={block.isPending}
                      onPress={() => void blockAuthor(r)}
                    />
                  ) : null}
                  {canSuspend && r.authorHistory && !r.authorHistory.suspended ? (
                    <Button
                      title={t("mobile.admin.confess.suspendAuthor", "Suspend the author")}
                      icon="hourglass-top"
                      variant="ghost"
                      size="sm"
                      color={statusColors.warning}
                      disabled={suspend.isPending}
                      onPress={() => void suspendAuthor(r)}
                    />
                  ) : null}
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
            title={status === "OPEN" ? t("mobile.admin.confess.reportsEmptyOpen", "No open reports") : t("mobile.admin.confess.reportsEmptyOther", "Nothing here")}
            message={t("mobile.admin.confess.reportsEmptyMessage", "When members report a confession or a comment on the wall, it shows up here.")}
            color={a.color}
          />
        )
      }
      ListFooterComponent={d ? <Pager page={d.page} pageCount={d.totalPages} total={d.total} onPage={setPage} color={a.color} /> : undefined}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
