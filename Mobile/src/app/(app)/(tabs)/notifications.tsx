/**
 * Notifications (account.md → Notifications → Inbox), opened from the bell on
 * Home and Discover. Unread crisis alerts are pinned under "Needs you now",
 * then everything unread under "New" (with "Mark all read"), then the rest by
 * day. People's notifications show the person's initials (the name is the
 * start of the title); the others show the type's icon.
 */
import { memo, useMemo } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { notificationBucket, NOTIFICATION_BUCKET_LABEL, notificationMeta, useMarkRead, useNotifications } from "@/features/notifications";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { openWebPath } from "@/lib/utils/web-path";
import { useTheme } from "@/theme";
import { AppText, Avatar, EmptyState, ErrorView, IconTile, LoadingMore, PageList, SectionHeader, SkeletonRow, toast } from "@/ui";
import type { Account } from "@/types/api-types";

type Row =
  | { kind: "heading"; id: string; label: string; action?: boolean; urgent?: boolean }
  | { kind: "item"; n: Account.AccountNotification; last: boolean };

/** Types whose title starts with the person who did it ("Aisha commented on your post"). */
const PEOPLE: ReadonlySet<Account.AccountNotificationType> = new Set([
  "POST_LIKE",
  "POST_COMMENT",
  "COMMENT_REPLY",
  "FOLLOW",
  "CHAT_REPLY",
  "CHAT_MENTION",
  "CHAT_REACTION",
  "DIRECT_MESSAGE",
]);
const VERBS = /^(.+?) (liked|loved|sent|is|said|commented|started|replied|mentioned|reacted|messaged|wrote)\b/;

/** The person's name from the title, or null ("Someone", or not a people notification). */
function actorOf(n: Account.AccountNotification): string | null {
  if (!PEOPLE.has(n.type)) return null;
  const name = n.title.match(VERBS)?.[1]?.trim();
  return name && name.length <= 60 && !/^someone$/i.test(name) ? name : null;
}

const NotificationRow = memo(function NotificationRow({ n, last, onOpen }: { n: Account.AccountNotification; last: boolean; onOpen: (n: Account.AccountNotification) => void }) {
  const { colors, spacing, scheme } = useTheme();
  const t = useT();
  const meta = notificationMeta(n.type);
  const crisis = n.type === "CRISIS_ALERT";
  const actor = actorOf(n);
  const time = timeAgo(n.createdAt);

  return (
    <Pressable
      onPress={() => onOpen(n)}
      accessibilityRole="button"
      accessibilityLabel={
        n.body
          ? n.isRead
            ? t("mobile.notifications.rowA11yBody", "{title}. {body}. {time}", { title: n.title, body: n.body.replace(/\.$/, ""), time })
            : t("mobile.notifications.rowA11yUnreadBody", "Unread. {title}. {body}. {time}", { title: n.title, body: n.body.replace(/\.$/, ""), time })
          : n.isRead
            ? t("mobile.notifications.rowA11y", "{title}. {time}", { title: n.title, time })
            : t("mobile.notifications.rowA11yUnread", "Unread. {title}. {time}", { title: n.title, time })
      }
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "flex-start",
        gap: spacing.md + 2,
        paddingVertical: spacing.md + 2,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {actor ? (
        <Avatar name={actor} size={42} />
      ) : PEOPLE.has(n.type) ? (
        <Avatar anonymous size={42} />
      ) : (
        <IconTile icon={meta.icon} size={42} color={crisis ? colors.danger : undefined} />
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <AppText style={{ fontSize: 15.5, lineHeight: 20.5, fontWeight: n.isRead ? "500" : "700", color: crisis ? colors.danger : colors.text }}>{n.title}</AppText>
        {n.body ? (
          <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19 }}>
            {n.body}
          </AppText>
        ) : null}
        <AppText variant="caption" tone="muted">
          {time}
        </AppText>
      </View>
    </Pressable>
  );
});

export default function NotificationsScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const inbox = useNotifications();
  const markRead = useMarkRead();

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    const push = (list: Account.AccountNotification[]) => list.forEach((n, i) => out.push({ kind: "item", n, last: i === list.length - 1 }));
    // Crisis alerts are pinned to the top, whatever their age.
    const crisis = inbox.items.filter((n) => n.type === "CRISIS_ALERT" && !n.isRead);
    const unread = inbox.items.filter((n) => !n.isRead && n.type !== "CRISIS_ALERT");
    const read = inbox.items.filter((n) => n.isRead);
    if (crisis.length) {
      out.push({ kind: "heading", id: "crisis", label: t("mobile.notifications.needsYouNow", "Needs you now"), urgent: true, action: !unread.length });
      push(crisis);
    }
    if (unread.length) {
      out.push({ kind: "heading", id: "new", label: t("mobile.notifications.new", "New"), action: true });
      push(unread);
    }
    let current = "";
    let group: Account.AccountNotification[] = [];
    const flush = () => {
      if (group.length) push(group);
      group = [];
    };
    for (const n of read) {
      const bucket = notificationBucket(n.createdAt);
      if (bucket !== current) {
        flush();
        current = bucket;
        out.push({ kind: "heading", id: bucket, label: t.msg(NOTIFICATION_BUCKET_LABEL[bucket]) });
      }
      group.push(n);
    }
    flush();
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

  return (
    <PageList<Row>
      area="notifications"
      title={t("mobile.notifications.title2", "Notifications")}
      back
      data={inbox.isPending || inbox.isError ? [] : rows}
      keyExtractor={(r) => (r.kind === "heading" ? `h-${r.id}` : r.n.id)}
      renderItem={({ item, index }) =>
        item.kind === "heading" ? (
          <View style={{ paddingTop: index === 0 ? 0 : spacing.lg, paddingBottom: spacing.xxs }}>
            <SectionHeader
              title={item.label}
              actionLabel={item.action && inbox.unread > 0 ? t("mobile.notifications.markAllRead", "Mark all read") : undefined}
              onAction={item.action && inbox.unread > 0 ? markAll : undefined}
            />
          </View>
        ) : (
          <NotificationRow n={item.n} last={item.last} onOpen={open} />
        )
      }
      ListEmptyComponent={
        inbox.isPending ? (
          <View style={{ gap: spacing.md }}>
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </View>
        ) : inbox.isError ? (
          <ErrorView error={inbox.error} onRetry={() => inbox.refetch()} />
        ) : (
          <View style={{ paddingTop: spacing.xxl + spacing.lg }}>
            <EmptyState
              emoji="🔔"
              title={t("mobile.notifications.caughtUpTitle", "You're all caught up!")}
              message={t("mobile.notifications.caughtUpMessage", "Nothing new right now. Why not brighten someone's day while you're here?")}
              actionLabel={t("mobile.notifications.cheerSomeone", "Cheer someone on")}
              onAction={() => router.navigate("/")}
            />
          </View>
        )
      }
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (inbox.hasNextPage && !inbox.isFetchingNextPage) void inbox.fetchNextPage();
      }}
      ListFooterComponent={inbox.isFetchingNextPage ? <LoadingMore /> : undefined}
      refreshing={inbox.isRefetching && !inbox.isFetchingNextPage}
      onRefresh={() => void inbox.refetch()}
    />
  );
}
