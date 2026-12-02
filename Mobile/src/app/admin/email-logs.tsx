/**
 * Email logs: every send attempt sendEmail() recorded (QUEUED → SENT/FAILED),
 * newest first. Contract: admin-core.md "Settings → Email logs".
 */
import { useState } from "react";
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { adminKey, emailLogsAdmin, humanize, readableDateTime, useAdminQuery } from "@/features/admin";
import { msg, useT, type Msg } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Card, Chip, EmptyState, ErrorView, IconButton, LoadingView, Pager, PageList, SearchField, SegmentedControl, StatusPill } from "@/ui";
import type { AdminCore } from "@/types/api-types";

type Status = AdminCore.AdminEmailStatus;
type StatusFilter = "all" | Status;

const STATUS_COLOR: Record<Status, string> = {
  SENT: statusColors.success,
  FAILED: statusColors.danger,
  QUEUED: statusColors.warning,
};

const STATUS_OPTIONS: readonly { value: StatusFilter; label: Msg }[] = [
  { value: "all", label: msg("mobile.admin.emailLogs.filterAll", "All") },
  { value: "SENT", label: msg("mobile.admin.emailLogs.filterSent", "Sent") },
  { value: "FAILED", label: msg("mobile.admin.emailLogs.filterFailed", "Failed") },
  { value: "QUEUED", label: msg("mobile.admin.emailLogs.filterQueued", "Queued") },
];

function DetailRow({ label, value, selectable }: { label: string; value: string; selectable?: boolean }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="label">{label}</AppText>
      <AppText selectable={selectable} tone="muted">
        {value}
      </AppText>
    </View>
  );
}

function LogDetailSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const { width } = useWindowDimensions();
  const a = useArea("notifications");
  const q = useAdminQuery(adminKey("email-log", id), () => emailLogsAdmin.get(id ?? ""), !!id);
  const it = id ? q.data?.item : undefined;

  return (
    <Modal visible={!!id} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: width >= 640 ? "center" : "flex-end", alignItems: "center" }}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={t("mobile.admin.emailLogs.closeDetails", "Close details")}
      >
        <Pressable onPress={() => undefined} accessible={false} style={{ width: "100%", maxWidth: 560, maxHeight: "90%", backgroundColor: colors.surface, borderRadius: radius.xxl, padding: spacing.lg }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <AppText variant="section" style={{ flex: 1 }} accessibilityRole="header">
              {t("mobile.admin.emailLogs.detailsTitle", "Email details")}
            </AppText>
            <IconButton icon="close" label={t("mobile.admin.emailLogs.close", "Close")} onPress={onClose} />
          </View>
          {q.isPending ? (
            <LoadingView />
          ) : !it ? (
            <ErrorView error={q.error} onRetry={() => void q.refetch()} />
          ) : (
            <ScrollView contentContainerStyle={{ gap: spacing.md, paddingTop: spacing.sm }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
                <StatusPill label={humanize(it.status)} color={STATUS_COLOR[it.status]} />
                {it.templateSlug ? <StatusPill label={it.templateSlug} color={a.color} /> : null}
              </View>
              <DetailRow label={t("mobile.admin.emailLogs.subject", "Subject")} value={it.subject} selectable />
              <DetailRow label={t("mobile.admin.emailLogs.to", "To")} value={it.toEmail} selectable />
              <DetailRow label={t("mobile.admin.emailLogs.from", "From")} value={it.fromEmail} selectable />
              <DetailRow label={t("mobile.admin.emailLogs.logged", "Logged")} value={readableDateTime(it.createdAt)} />
              {it.sentAt ? <DetailRow label={t("mobile.admin.emailLogs.sent", "Sent")} value={readableDateTime(it.sentAt)} /> : null}
              <DetailRow label={t("mobile.admin.emailLogs.providerId", "Provider message id")} value={it.providerId ?? t("mobile.admin.emailLogs.providerIdNone", "None (not accepted by the provider)")} selectable />
              {it.errorMessage ? (
                <Card color={statusColors.danger} tinted>
                  <AppText variant="label">{t("mobile.admin.emailLogs.error", "Error")}</AppText>
                  <AppText selectable tone="danger">
                    {it.errorMessage}
                  </AppText>
                </Card>
              ) : null}
            </ScrollView>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export default function EmailLogs() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const a = useArea("notifications");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [template, setTemplate] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);

  const list = useAdminQuery(adminKey("email-logs", status, template, q.trim(), page), () =>
    emailLogsAdmin.list({ status, templateSlug: template ?? undefined, q: q.trim() || undefined, page, perPage: 25 }),
  );
  const d = list.data;
  const filtered = status !== "all" || !!template || !!q.trim();

  return (
    <>
      <PageList
        area="notifications"
        title={t("mobile.admin.emailLogs.title", "Email logs 📬")}
        subtitle={d ? t.plural("mobile.admin.emailLogs.count", d.total, { one: "{count} send attempt", other: "{count} send attempts" }) : t("mobile.admin.emailLogs.subtitle", "Every email the platform tried to send")}
        back
        controls={
          <View style={{ gap: spacing.sm }}>
            <SearchField
              value={q}
              onChangeText={(v) => {
                setQ(v);
                setPage(1);
              }}
              label={t("mobile.admin.emailLogs.searchLabel", "Search by recipient")}
              placeholder={t("mobile.admin.emailLogs.searchPlaceholder", "Search recipient email")}
            />
            <SegmentedControl
              options={STATUS_OPTIONS.map((o) => ({ value: o.value, label: t.msg(o.label) }))}
              value={status}
              onChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
              color={a.strong}
              accessibilityLabel={t("mobile.admin.emailLogs.filterByStatus", "Filter by status")}
            />
            {d && d.templateSlugs.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
                <Chip label={t("mobile.admin.emailLogs.allTemplates", "All templates")} color={a.color} activeColor={a.strong} textColor={a.text} active={!template} onPress={() => { setTemplate(null); setPage(1); }} />
                {d.templateSlugs.map((slug) => (
                  <Chip key={slug} label={slug} color={a.color} activeColor={a.strong} textColor={a.text} active={template === slug} onPress={() => { setTemplate(slug); setPage(1); }} />
                ))}
              </ScrollView>
            ) : null}
          </View>
        }
        data={d?.items ?? []}
        keyExtractor={(x) => x.id}
        renderItem={({ item: x }) => (
          <Card onPress={() => setOpenId(x.id)} accessibilityLabel={t("mobile.admin.emailLogs.rowA11y", "{status}: {subject}, to {email}. Open details", { status: humanize(x.status), subject: x.subject, email: x.toEmail })} color={STATUS_COLOR[x.status]}>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.md }}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="cardTitle" numberOfLines={1}>
                  {x.subject}
                </AppText>
                <AppText variant="caption" tone="muted" numberOfLines={1}>
                  {x.toEmail}
                </AppText>
                <AppText variant="caption" style={{ color: colors.textSubtle }} numberOfLines={1}>
                  {x.templateSlug ?? t("mobile.admin.emailLogs.noTemplate", "No template")} · {timeAgo(x.createdAt)}
                </AppText>
              </View>
              <View style={{ alignItems: "flex-end", gap: spacing.xs }}>
                <StatusPill label={humanize(x.status)} color={STATUS_COLOR[x.status]} />
                {x.hasError ? (
                  <AppText variant="caption" tone="danger">
                    {t("mobile.admin.emailLogs.hasError", "Has error")}
                  </AppText>
                ) : null}
              </View>
            </View>
          </Card>
        )}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListEmptyComponent={
          list.isPending ? (
            <LoadingView />
          ) : list.isError ? (
            <ErrorView error={list.error} onRetry={() => void list.refetch()} />
          ) : (
            <EmptyState
              emoji="📭"
              title={filtered ? t("mobile.admin.emailLogs.emptyFiltered", "Nothing matches") : t("mobile.admin.emailLogs.emptyTitle", "No emails logged yet")}
              message={filtered ? t("mobile.admin.emailLogs.emptyFilteredMessage", "Try another filter or search.") : t("mobile.admin.emailLogs.emptyMessage", "Every send attempt shows up here, including failed and test sends.")}
              color={a.color}
            />
          )
        }
        ListFooterComponent={d ? <Pager page={d.page} pageCount={d.totalPages} total={d.total} onPage={setPage} color={a.color} /> : undefined}
        refreshing={list.isRefetching}
        onRefresh={() => void list.refetch()}
      />
      <LogDetailSheet id={openId} onClose={() => setOpenId(null)} />
    </>
  );
}
