/**
 * Unusual activity (GET /api/admin/activity, POST /api/admin/activity/scan,
 * POST /api/admin/activity/[id]; members.manage). Members whose recent
 * activity looks unusual, highest score first. Nothing happens to them
 * automatically: the admin looks, acts from the member's page, then marks
 * the flag reviewed (it stays closed until the score goes higher).
 */
import { useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { activityAdmin, adminKey, readableDateTime, signalEmoji, signalText, useAdminMutation, useAdminQuery } from "@/features/admin";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useStatusColors, useTheme } from "@/theme";
import { AppText, Avatar, Button, Card, Emoji, EmptyState, ErrorView, Icon, LoadingView, Pager, PageList, promptText, SegmentedControl, StatusPill } from "@/ui";
import type { ActivityMonitor as AM } from "@/types/api-types";

type Tab = AM.Status | "ALL";

export default function AdminActivity() {
  const { colors, spacing } = useTheme();
  const sc = useStatusColors();
  const t = useT();
  const a = useArea("admin");
  const [status, setStatus] = useState<Tab>("OPEN");
  const [page, setPage] = useState(1);
  const list = useAdminQuery(adminKey("activity", status, page), () => activityAdmin.list({ status, page }));
  const invalidate = [["admin", "activity"], ["admin", "audit-log"], ["admin", "user-activity"]];

  const scan = useAdminMutation(() => activityAdmin.scan(), {
    success: (r) =>
      t("mobile.admin.activity.scanDone", "Checked. {flagged} flagged, {newlyOpen} new, {cleared} cleared.", {
        flagged: t.number(r.flagged),
        newlyOpen: t.number(r.newlyOpen),
        cleared: t.number(r.cleared),
      }),
    invalidate: [["admin", "activity"]],
  });
  const review = useAdminMutation(({ id, b }: { id: string; b: AM.ReviewRequest }) => activityAdmin.review(id, b).then(() => b.action), {
    success: (action) => (action === "review" ? t("mobile.admin.activity.reviewedToast", "Marked reviewed") : t("mobile.admin.activity.reopenedToast", "Reopened")),
    invalidate,
  });

  const d = list.data;
  const counts = d?.counts;
  const pageCount = d ? Math.max(1, Math.ceil(d.total / Math.max(1, d.perPage))) : 1;

  const markReviewed = async (f: AM.Flag) => {
    const note = await promptText({
      title: t("mobile.admin.activity.reviewTitle", "Mark {name} as reviewed?", { name: f.user.displayName }),
      message: t("mobile.admin.activity.reviewMessage", "It stays closed unless their activity gets more unusual. Note for the team (optional):"),
      confirmText: t("mobile.admin.activity.markReviewed", "Mark reviewed"),
      multiline: true,
      maxLength: 1000,
    });
    if (note === null) return;
    review.mutate({ id: f.id, b: { action: "review", ...(note.trim() ? { note: note.trim() } : {}) } });
  };

  const tabs: { value: Tab; label: string; count?: number }[] = [
    { value: "OPEN", label: t("mobile.admin.activity.tabOpen", "Open"), count: counts?.OPEN },
    { value: "REVIEWED", label: t("mobile.admin.activity.tabReviewed", "Reviewed"), count: counts?.REVIEWED },
    { value: "ALL", label: t("mobile.admin.activity.tabAll", "All"), count: counts ? counts.OPEN + counts.REVIEWED : undefined },
  ];

  return (
    <PageList
      area="admin"
      title={t("mobile.admin.activity.title", "Unusual activity")}
      subtitle={t("mobile.admin.activity.intro", "Members whose recent activity looks unusual. Nothing happens to them automatically: look at their activity and act from their page.")}
      controls={
        <View style={{ gap: spacing.sm }}>
          <SegmentedControl<Tab>
            options={tabs}
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            color={a.strong}
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
            <AppText variant="caption" tone="muted" style={{ flex: 1, minWidth: 160 }}>
              {d
                ? d.lastScanAt
                  ? t("mobile.admin.activity.lastChecked", "Last checked {ago}", { ago: timeAgo(d.lastScanAt) })
                  : t("mobile.admin.activity.notChecked", "Not checked since the server restarted. It checks every hour.")
                : " "}
            </AppText>
            <Button
              title={t("mobile.admin.activity.checkNow", "Check now")}
              icon="refresh"
              variant="tonal"
              size="sm"
              color={a.color}
              textColor={a.text}
              loading={scan.isPending}
              onPress={() => scan.mutate(undefined)}
            />
          </View>
        </View>
      }
      data={d?.items ?? []}
      keyExtractor={(f) => f.id}
      renderItem={({ item: f }) => {
        const open = f.status === "OPEN";
        const u = f.user;
        return (
          <Card color={open ? statusColors.warning : statusColors.success}>
            <Pressable
              onPress={() => router.push({ pathname: "/admin/users/[id]", params: { id: u.id } })}
              accessibilityRole="button"
              accessibilityLabel={t("mobile.admin.activity.openMemberA11y", "Open {name}'s page. Score {score}.", { name: u.displayName, score: t.number(f.score) })}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md, opacity: pressed ? 0.7 : 1 })}
            >
              <Avatar uri={u.avatarUrl} name={u.displayName} size={44} color={a.color} />
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="cardTitle" numberOfLines={1}>
                  {u.displayName}
                </AppText>
                <AppText variant="caption" tone="muted" numberOfLines={1}>
                  {u.email}
                </AppText>
              </View>
              <StatusPill label={t("mobile.admin.activity.score", "Score {score}", { score: t.number(f.score) })} color={open ? statusColors.danger : statusColors.neutral} />
              <Icon name="chevron-right" size={18} color={colors.textMuted} />
            </Pressable>

            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
              <StatusPill label={open ? t("mobile.admin.activity.statusOpen", "Open") : t("mobile.admin.activity.statusReviewed", "Reviewed")} color={open ? statusColors.warning : statusColors.success} />
              {!u.isActive ? <StatusPill label={t("mobile.admin.activity.deactivated", "Deactivated")} color={statusColors.neutral} /> : null}
            </View>

            <AppText variant="caption" tone="muted">
              {u.lastLoginAt
                ? t("mobile.admin.activity.joinedLastSignIn", "Joined {joined} · last sign-in {seen}", { joined: t.date(u.createdAt), seen: timeAgo(u.lastLoginAt) })
                : t("mobile.admin.activity.joinedNeverSignedIn", "Joined {joined} · never signed in", { joined: t.date(u.createdAt) })}
            </AppText>
            {u.suspendedUntil ? (
              <AppText variant="caption" style={{ color: sc.text.warning, fontWeight: "700" }}>
                {t("mobile.admin.activity.suspendedUntil", "Suspended until {date}", { date: readableDateTime(u.suspendedUntil) })}
              </AppText>
            ) : null}

            <View style={{ gap: spacing.xs, borderLeftWidth: 3, borderLeftColor: open ? statusColors.warning : colors.borderSoft, paddingLeft: spacing.sm }}>
              {f.signals.map((s) => (
                <View key={s.kind} style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.xs }}>
                  <Emoji size={15}>{signalEmoji(s.kind)}</Emoji>
                  <AppText style={{ flex: 1 }}>{signalText(s)}</AppText>
                </View>
              ))}
            </View>

            <AppText variant="caption" tone="muted">
              {t("mobile.admin.activity.firstNoticed", "First noticed {first} · last seen {last}", { first: timeAgo(f.firstSeenAt), last: timeAgo(f.lastSeenAt) })}
            </AppText>

            {!open && f.reviewedAt ? (
              <View style={{ gap: 2 }}>
                <AppText variant="caption" tone="muted">
                  {t("mobile.admin.activity.reviewedBy", "Reviewed by {name} {ago}", { name: f.reviewedBy ?? t("mobile.admin.activity.anAdmin", "an admin"), ago: timeAgo(f.reviewedAt) })}
                </AppText>
                {f.reviewNote ? (
                  <AppText selectable tone="muted">
                    {t("mobile.admin.activity.reviewNote", "“{note}”", { note: f.reviewNote })}
                  </AppText>
                ) : null}
              </View>
            ) : null}

            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
              <Button
                title={t("mobile.admin.activity.openMember", "Member page")}
                icon="open-in-new"
                variant="ghost"
                size="sm"
                color={a.text}
                onPress={() => router.push({ pathname: "/admin/users/[id]", params: { id: u.id } })}
              />
              {open ? (
                <Button
                  title={t("mobile.admin.activity.markReviewed", "Mark reviewed")}
                  icon="check"
                  variant="tonal"
                  size="sm"
                  color={sc.fill.success}
                  textColor={sc.text.success}
                  disabled={review.isPending}
                  onPress={() => void markReviewed(f)}
                />
              ) : (
                <Button
                  title={t("mobile.admin.activity.reopen", "Reopen")}
                  icon="undo"
                  variant="ghost"
                  size="sm"
                  color={colors.textMuted}
                  disabled={review.isPending}
                  onPress={() => review.mutate({ id: f.id, b: { action: "reopen" } })}
                />
              )}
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
            emoji={status === "REVIEWED" ? "🗂️" : "✅"}
            title={status === "REVIEWED" ? t("mobile.admin.activity.emptyReviewed", "Nothing reviewed yet.") : t("mobile.admin.activity.empty", "Nothing unusual right now.")}
            message={t("mobile.admin.activity.emptyMessage", "Members are checked every hour. Tap Check now to check straight away.")}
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
