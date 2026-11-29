import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { adminKey, humanize, postsAdmin, statusColor, useAdminMutation, useAdminQuery } from "@/features/admin";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, Icon, LoadingView, Pager, PageList, promptText, SegmentedControl, SelectField, StatusPill } from "@/ui";
import type { AdminCore } from "@/types/api-types";

type Status = "all" | "open" | "resolved" | "dismissed";
const REASONS: readonly { value: AdminCore.AdminReportReason; label: string }[] = [
  { value: "SELF_HARM", label: "Self-harm" },
  { value: "HARASSMENT", label: "Harassment" },
  { value: "HATE_SPEECH", label: "Hate speech" },
  { value: "ADULT_CONTENT", label: "Adult content" },
  { value: "SPAM", label: "Spam" },
  { value: "MISINFORMATION", label: "Misinformation" },
  { value: "OFF_TOPIC", label: "Off topic" },
  { value: "OTHER", label: "Other" },
];

export default function PostReports() {
  const { colors, spacing } = useTheme();
  const a = useArea("danger");
  const [status, setStatus] = useState<Status>("open");
  const [reason, setReason] = useState<AdminCore.AdminReportReason | "">("");
  const [page, setPage] = useState(1);
  const list = useAdminQuery(adminKey("reports", status, reason, page), () => postsAdmin.reports({ status, reason: reason || undefined, page, perPage: 20 }));
  const resolve = useAdminMutation(({ id, b }: { id: string; b: AdminCore.AdminReportResolveRequest }) => postsAdmin.resolveReport(id, b), {
    success: "Report handled ✅",
    invalidate: [["admin", "reports"], ["admin", "posts"], ["admin", "posts-stats"]],
  });
  const d = list.data;

  const handle = async (r: AdminCore.AdminReport, outcome: AdminCore.AdminReportResolveRequest["outcome"]) => {
    const note = await promptText({
      title: outcome === "remove" ? `Remove the ${r.targetType.toLowerCase()}?` : outcome === "keep" ? "Keep it up?" : "Dismiss this report?",
      message: "Note for the team (optional). The reporter isn't notified.",
      confirmText: outcome === "remove" ? "Remove" : outcome === "keep" ? "Keep" : "Dismiss",
      destructive: outcome === "remove",
    });
    if (note !== null) resolve.mutate({ id: r.id, b: { outcome, note: note || undefined } });
  };

  return (
    <PageList
      area="danger"
      title="Reports 🚩"
      subtitle={d ? `${d.total} ${status === "all" ? "" : status} report${d.total === 1 ? "" : "s"}` : "Flagged posts and comments"}
      controls={
        <View style={{ gap: spacing.sm }}>
          <SegmentedControl<Status>
            options={[
              { value: "open", label: "Open" },
              { value: "resolved", label: "Resolved" },
              { value: "dismissed", label: "Dismissed" },
              { value: "all", label: "All" },
            ]}
            value={status}
            onChange={(v) => { setStatus(v); setPage(1); }}
            color={statusColors.danger}
          />
          <SelectField label="Reason" value={reason} options={REASONS} onChange={(v) => { setReason(v); setPage(1); }} onClear={() => setReason("")} clearLabel="All reasons" placeholder="All reasons" />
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
                <Icon name="sos" size={18} color={statusColors.danger} />
                <AppText variant="label" style={{ color: colors.danger }}>
                  Possible self-harm — check on this first
                </AppText>
              </View>
            ) : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, alignItems: "center" }}>
              <StatusPill label={humanize(r.reason)} color={statusColors.danger} />
              <StatusPill label={r.targetType === "POST" ? "Post" : "Comment"} color={a.second} />
              <StatusPill label={humanize(r.status)} color={statusColor(r.status)} />
              <AppText variant="caption" tone="muted">
                {timeAgo(r.createdAt)} · by {r.reporterName ?? "a member"}
              </AppText>
            </View>
            <AppText variant="caption" tone="muted">
              {r.targetAuthorName} wrote:
            </AppText>
            <AppText style={{ borderLeftWidth: 3, borderLeftColor: a.color, paddingLeft: spacing.sm }}>{r.targetPreview}</AppText>
            {r.notes ? <AppText tone="muted">Reporter: “{r.notes}”</AppText> : null}
            {r.resolution ? (
              <AppText variant="caption" tone="muted">
                {r.resolvedByName ?? "An admin"}: {r.resolution}
              </AppText>
            ) : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
              <Button title="Open post" icon="open-in-new" variant="ghost" size="sm" color={a.text} onPress={() => router.push({ pathname: "/admin/posts/[id]", params: { id: r.postId } })} />
              {r.status === "OPEN" ? (
                <>
                  <Button title="Remove it" icon="remove-circle-outline" variant="danger" size="sm" disabled={resolve.isPending} onPress={() => void handle(r, "remove")} />
                  <Button title="Keep" icon="check" variant="tonal" size="sm" color={statusColors.success} disabled={resolve.isPending} onPress={() => void handle(r, "keep")} />
                  <Button title="Dismiss" icon="close" variant="ghost" size="sm" color={colors.textMuted} disabled={resolve.isPending} onPress={() => void handle(r, "dismiss")} />
                </>
              ) : null}
            </View>
          </Card>
        );
      }}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={list.isPending ? <LoadingView /> : list.isError ? <ErrorView error={list.error} onRetry={() => list.refetch()} /> : <EmptyState emoji="🕊️" title={status === "open" ? "No open reports" : "Nothing here"} message="When members flag a post or comment, it shows up here." color={a.color} />}
      ListFooterComponent={d ? <Pager page={d.page} pageCount={d.totalPages} total={d.total} onPage={setPage} color={a.color} /> : undefined}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
