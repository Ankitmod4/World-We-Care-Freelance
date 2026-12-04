import { memo, useMemo } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { NOTIFICATION_BUCKET_LABEL, notificationBucket, notificationMeta, useMarkRead, useNotifications } from "@/features/notifications";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { openWebPath } from "@/lib/utils/web-path";
import { alpha, statusColors, useArea, useTheme, useTintedFill } from "@/theme";
import { AppText, EmptyState, ErrorView, GroupHeading, Icon, LoadingView, PageList, toast } from "@/ui";
import type { Account } from "@/types/api-types";

type Row = { kind: "heading"; id: string; label: string; count: number; urgent?: boolean } | { kind: "item"; n: Account.AccountNotification };

const NotificationRow = memo(function NotificationRow({
  n,
  onOpen,
}: {
  n: Account.AccountNotification;
  onOpen: (n: Account.AccountNotification) => void;
}) {
  const { colors, spacing, radius } = useTheme();
  const tinted = useTintedFill();
  const t = useT();
  const meta = notificationMeta(n.type);
  const crisis = n.type === "CRISIS_ALERT";

  return (
    <Pressable
      onPress={() => onOpen(n)}
      accessibilityRole="button"
      accessibilityLabel={
        n.body
          ? n.isRead
            ? t("mobile.notifications.rowA11yBody", "{title}. {body}. {time}", { title: n.title, body: n.body.replace(/\.$/, ""), time: timeAgo(n.createdAt) })
            : t("mobile.notifications.rowA11yUnreadBody", "Unread. {title}. {body}. {time}", { title: n.title, body: n.body.replace(/\.$/, ""), time: timeAgo(n.createdAt) })
          : n.isRead
            ? t("mobile.notifications.rowA11y", "{title}. {time}", { title: n.title, time: timeAgo(n.createdAt) })
            : t("mobile.notifications.rowA11yUnread", "Unread. {title}. {time}", { title: n.title, time: timeAgo(n.createdAt) })
      }
      style={({ pressed }) => ({
        flexDirection: "row",
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: radius.xl - 2,
        borderWidth: 1,
        borderColor: crisis ? alpha(statusColors.danger, "66") : n.isRead ? colors.border : alpha(meta.color, "55"),
        backgroundColor: crisis ? tinted(statusColors.danger, "14") : n.isRead ? colors.surface : tinted(meta.color, "0D"),
        transform: [{ scale: pressed ? 0.985 : 1 }],
      })}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: alpha(meta.color, "22"),
        }}
      >
        <Icon name={meta.icon} size={20} color={meta.color} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText style={{ fontWeight: n.isRead ? "500" : "700" }}>{n.title}</AppText>
        {n.body ? (
          <AppText variant="caption" tone="muted">
            {n.body}
          </AppText>
        ) : null}
        <AppText variant="caption" style={{ color: colors.textSubtle }}>
          {timeAgo(n.createdAt)}
        </AppText>
      </View>
      {!n.isRead ? <View style={{ width: 9, height: 9, borderRadius: 5, marginTop: 6, backgroundColor: meta.color }} /> : null}
    </Pressable>
  );
});

export default function NotificationsScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("notifications");
  const inbox = useNotifications();
  const markRead = useMarkRead();

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    // Crisis alerts are pinned to the top, whatever their age.
    const crisis = inbox.items.filter((n) => n.type === "CRISIS_ALERT" && !n.isRead);
    const rest = inbox.items.filter((n) => !(n.type === "CRISIS_ALERT" && !n.isRead));
    if (crisis.length) {
      out.push({ kind: "heading", id: "crisis", label: t("mobile.notifications.needsYouNow", "Needs you now"), count: crisis.length, urgent: true });
      crisis.forEach((n) => out.push({ kind: "item", n }));
    }
    let current = "";
    for (const n of rest) {
      const bucket = notificationBucket(n.createdAt);
      if (bucket !== current) {
        current = bucket;
        out.push({
          kind: "heading",
          id: bucket,
          label: t.msg(NOTIFICATION_BUCKET_LABEL[bucket]),
          count: rest.filter((x) => notificationBucket(x.createdAt) === bucket).length,
        });
      }
      out.push({ kind: "item", n });
    }
    return out;
  }, [inbox.items, t]);

  const open = (n: Account.AccountNotification) => {
    if (!n.isRead) markRead.mutate([n.id]);
    openWebPath(n.actionUrl);
  };

  const markAll = () =>
    markRead.mutate(undefined, {
      onSuccess: () => toast(t("mobile.notifications.allCaughtUpToast", "All caught up"), "success"),
      onError: (e) => toast(errorMessage(e), "error"),
    });

  const subtitle = inbox.isPending
    ? t("mobile.notifications.loading", "Loading…")
    : inbox.unread > 0
      ? t.plural("mobile.notifications.unreadCount", inbox.unread, { one: "{count} unread", other: "{count} unread" })
      : t("mobile.notifications.allCaughtUp", "You're all caught up");

  return (
    <PageList<Row>
      area="notifications"
      title={t("mobile.notifications.title", "Alerts")}
      subtitle={subtitle}
      back={false}
      action={inbox.unread > 0 ? { label: t("mobile.notifications.markAllRead", "Mark all read"), icon: "done-all", onPress: markAll } : undefined}
      data={inbox.isPending || inbox.isError ? [] : rows}
      keyExtractor={(r) => (r.kind === "heading" ? `h-${r.id}` : r.n.id)}
      renderItem={({ item }) =>
        item.kind === "heading" ? (
          <View style={{ paddingTop: spacing.sm }}>
            <GroupHeading label={item.label} count={item.count} color={item.urgent ? statusColors.danger : a.text} />
          </View>
        ) : (
          <NotificationRow n={item.n} onOpen={open} />
        )
      }
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={
        inbox.isPending ? (
          <LoadingView />
        ) : inbox.isError ? (
          <ErrorView error={inbox.error} onRetry={() => inbox.refetch()} />
        ) : (
          <EmptyState
            emoji="🌿"
            title={t("mobile.notifications.allCaughtUp", "You're all caught up")}
            message={t("mobile.notifications.emptyMessage", "Replies, follows and updates on things you've shared will show up here.")}
            color={a.color}
          />
        )
      }
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (inbox.hasNextPage && !inbox.isFetchingNextPage) void inbox.fetchNextPage();
      }}
      ListFooterComponent={inbox.isFetchingNextPage ? <ActivityIndicator color={a.color} style={{ margin: spacing.lg }} /> : undefined}
      refreshing={inbox.isRefetching && !inbox.isFetchingNextPage}
      onRefresh={() => void inbox.refetch()}
    />
  );
}
