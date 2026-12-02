import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { adminKey, humanize, postsAdmin, statusColor, useAdminMutation, useAdminQuery } from "@/features/admin";
import { msg, useT, type Msg } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useStatusColors, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, Icon, LoadingView, Pager, PageList, promptText, SegmentedControl, SelectField, StatusPill } from "@/ui";
import type { AdminCore } from "@/types/api-types";

type Status = "all" | "open" | "resolved" | "dismissed";
const REASONS: readonly { value: AdminCore.AdminReportReason; label: Msg }[] = [
  { value: "SELF_HARM", label: msg("mobile.admin.reports.reason.selfHarm", "Self-harm") },
  { value: "HARASSMENT", label: msg("mobile.admin.reports.reason.harassment", "Harassment") },
  { value: "HATE_SPEECH", label: msg("mobile.admin.reports.reason.hateSpeech", "Hate speech") },
  { value: "ADULT_CONTENT", label: msg("mobile.admin.reports.reason.adultContent", "Adult content") },
  { value: "SPAM", label: msg("mobile.admin.reports.reason.spam", "Spam") },
  { value: "MISINFORMATION", label: msg("mobile.admin.reports.reason.misinformation", "Misinformation") },
  { value: "OFF_TOPIC", label: msg("mobile.admin.reports.reason.offTopic", "Off topic") },
  { value: "OTHER", label: msg("mobile.admin.reports.reason.other", "Other") },
];

export default function PostReports() {
  const { colors, spacing } = useTheme();
  const stText = useStatusColors().text;
  const t = useT();
  const a = useArea("danger");
  const [status, setStatus] = useState<Status>("open");
  const [reason, setReason] = useState<AdminCore.AdminReportReason | "">("");
  const [page, setPage] = useState(1);
  const list = useAdminQuery(adminKey("reports", status, reason, page), () => postsAdmin.reports({ status, reason: reason || undefined, page, perPage: 20 }));
  const resolve = useAdminMutation(({ id, b }: { id: string; b: AdminCore.AdminReportResolveRequest }) => postsAdmin.resolveReport(id, b), {
    success: t("mobile.admin.reports.handled", "Report handled ✅"),
    invalidate: [["admin", "reports"], ["admin", "posts"], ["admin", "posts-stats"]],
  });
  const d = list.data;

  const handle = async (r: AdminCore.AdminReport, outcome: AdminCore.AdminReportResolveRequest["outcome"]) => {
    const note = await promptText({
      maxLength: 2000,
      title:
        outcome === "remove"
          ? r.targetType === "POST"
            ? t("mobile.admin.reports.removePostTitle", "Remove the post?")
            : t("mobile.admin.reports.removeCommentTitle", "Remove the comment?")
          : outcome === "keep"
            ? t("mobile.admin.reports.keepTitle", "Keep it up?")
            : t("mobile.admin.reports.dismissTitle", "Dismiss this report?"),
      message: t("mobile.admin.reports.noteMessage", "Note for the team (optional). The reporter isn't notified."),
      confirmText: outcome === "remove" ? t("mobile.admin.reports.remove", "Remove") : outcome === "keep" ? t("mobile.admin.reports.keep", "Keep") : t("mobile.admin.reports.dismiss", "Dismiss"),
      destructive: outcome === "remove",
    });
    if (note !== null) resolve.mutate({ id: r.id, b: { outcome, note: note || undefined } });
  };

  return (
    <PageList
      area="danger"
      title={t("mobile.admin.reports.title", "Reports 🚩")}
      subtitle={
        d
          ? status === "open"
            ? t.plural("mobile.admin.reports.countOpen", d.total, { one: "{count} open report", other: "{count} open reports" })
            : status === "resolved"
              ? t.plural("mobile.admin.reports.countResolved", d.total, { one: "{count} resolved report", other: "{count} resolved reports" })
              : status === "dismissed"
                ? t.plural("mobile.admin.reports.countDismissed", d.total, { one: "{count} dismissed report", other: "{count} dismissed reports" })
                : t.plural("mobile.admin.reports.countAll", d.total, { one: "{count} report", other: "{count} reports" })
          : t("mobile.admin.reports.subtitle", "Flagged posts and comments")
      }
      controls={
        <View style={{ gap: spacing.sm }}>
          <SegmentedControl<Status>
            options={[
              { value: "open", label: t("mobile.admin.reports.filterOpen", "Open") },
              { value: "resolved", label: t("mobile.admin.reports.filterResolved", "Resolved") },
              { value: "dismissed", label: t("mobile.admin.reports.filterDismissed", "Dismissed") },
              { value: "all", label: t("mobile.admin.reports.filterAll", "All") },
            ]}
            value={status}
            onChange={(v) => { setStatus(v); setPage(1); }}
            color={statusColors.danger}
          />
          <SelectField label={t("mobile.admin.reports.reason", "Reason")} value={reason} options={REASONS.map((x) => ({ value: x.value, label: t.msg(x.label) }))} onChange={(v) => { setReason(v); setPage(1); }} onClear={() => setReason("")} clearLabel={t("mobile.admin.reports.allReasons", "All reasons")} placeholder={t("mobile.admin.reports.allReasons", "All reasons")} />
        </View>
      }
      data={d?.items ?? []}
      keyExtractor={(r) => r.id}
      renderItem={({ item: r }) => {
        const urgent = r.reason === "SELF_HARM" && r.status === "OPEN";
        return (
          <Card color={urgent ? statusColors.danger : undefined} tinted={urgent}>
            {urgent ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
                <Icon name="sos" size={18} color={stText.danger} />
                <AppText variant="label" style={{ color: colors.danger }}>
                  {t("mobile.admin.reports.selfHarmWarning", "Possible self-harm — check on this first")}
                </AppText>
              </View>
            ) : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, alignItems: "center" }}>
              <StatusPill label={humanize(r.reason)} color={statusColors.danger} />
              <StatusPill label={r.targetType === "POST" ? t("mobile.admin.reports.post", "Post") : t("mobile.admin.reports.comment", "Comment")} color={a.second} />
              <StatusPill label={humanize(r.status)} color={statusColor(r.status)} />
              <AppText variant="caption" tone="muted">
                {r.reporterName
                  ? t("mobile.admin.reports.reportedBy", "{ago} · by {name}", { ago: timeAgo(r.createdAt), name: r.reporterName })
                  : t("mobile.admin.reports.reportedByMember", "{ago} · by a member", { ago: timeAgo(r.createdAt) })}
              </AppText>
            </View>
            <AppText variant="caption" tone="muted">
              {t("mobile.admin.reports.authorWrote", "{name} wrote:", { name: r.targetAuthorName })}
            </AppText>
            <AppText style={{ borderLeftWidth: 3, borderLeftColor: a.color, paddingLeft: spacing.sm }}>{r.targetPreview}</AppText>
            {r.notes ? <AppText tone="muted">{t("mobile.admin.reports.reporterNote", "Reporter: “{note}”", { note: r.notes })}</AppText> : null}
            {r.resolution ? (
              <AppText variant="caption" tone="muted">
                {r.resolvedByName
                  ? t("mobile.admin.reports.resolution", "{name}: {resolution}", { name: r.resolvedByName, resolution: r.resolution })
                  : t("mobile.admin.reports.resolutionByAdmin", "An admin: {resolution}", { resolution: r.resolution })}
              </AppText>
            ) : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
              <Button title={t("mobile.admin.reports.openPost", "Open post")} icon="open-in-new" variant="ghost" size="sm" color={a.text} onPress={() => router.push({ pathname: "/admin/posts/[id]", params: { id: r.postId } })} />
              {r.status === "OPEN" ? (
                <>
                  <Button title={t("mobile.admin.reports.removeIt", "Remove it")} icon="remove-circle-outline" variant="danger" size="sm" disabled={resolve.isPending} onPress={() => void handle(r, "remove")} />
                  <Button title={t("mobile.admin.reports.keep", "Keep")} icon="check" variant="tonal" size="sm" color={statusColors.success} disabled={resolve.isPending} onPress={() => void handle(r, "keep")} />
                  <Button title={t("mobile.admin.reports.dismiss", "Dismiss")} icon="close" variant="ghost" size="sm" color={colors.textMuted} disabled={resolve.isPending} onPress={() => void handle(r, "dismiss")} />
                </>
              ) : null}
            </View>
          </Card>
        );
      }}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={list.isPending ? <LoadingView /> : list.isError ? <ErrorView error={list.error} onRetry={() => list.refetch()} /> : <EmptyState emoji="🕊️" title={status === "open" ? t("mobile.admin.reports.emptyOpen", "No open reports") : t("mobile.admin.reports.emptyOther", "Nothing here")} message={t("mobile.admin.reports.emptyMessage", "When members flag a post or comment, it shows up here.")} color={a.color} />}
      ListFooterComponent={d ? <Pager page={d.page} pageCount={d.totalPages} total={d.total} onPage={setPage} color={a.color} /> : undefined}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
