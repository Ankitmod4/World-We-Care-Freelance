import { useCallback, useMemo, useState, type ReactNode } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ActionSheet, type SheetAction } from "@/features/feed/components/ActionSheet";
import { sendReport } from "@/features/feed/components/ReportButton";
import { ReportSheet } from "@/features/feed/components/ReportSheet";
import {
  BlockedNotice,
  Composer,
  copyLabel,
  copyText,
  DayDivider,
  dayKey,
  dayLabel,
  MessageBubble,
  PendingRequestNotice,
  RequestView,
  ThreadOpeners,
  TypingBubble,
  useAcceptDm,
  useDeclineDm,
  useDeleteDm,
  useDmConversationAction,
  useDmThread,
  type PendingDm,
} from "@/features/messages";
import { useConfirmBlock } from "@/features/social";
import { isApiError } from "@/lib/api";
import { useT, type TFunction } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { hitSlopFor, useTheme } from "@/theme";
import { AppText, Avatar, EmptyState, ErrorView, Icon, IconButton, LoadingMore, SkeletonRow, toast, usePageGutter } from "@/ui";
import type { MessagingLive as ML } from "@/types/api-types";

/** Consecutive bubbles from one sender within this window are visually joined. */
const JOIN_MS = 5 * 60_000;

type Row =
  | { kind: "day"; key: string; label: string }
  | { kind: "msg"; key: string; msg: ML.DmMessage; joinedAbove: boolean; joinedBelow: boolean; receipt: string | null }
  | { kind: "pending"; key: string; p: PendingDm; joinedAbove: boolean; joinedBelow: boolean };

interface Entry {
  own: boolean;
  createdAt: string;
  msg?: ML.DmMessage;
  p?: PendingDm;
}

function joined(x: Entry | undefined, y: Entry | undefined): boolean {
  if (!x || !y || x.own !== y.own || dayKey(x.createdAt) !== dayKey(y.createdAt)) return false;
  return Math.abs(new Date(y.createdAt).getTime() - new Date(x.createdAt).getTime()) < JOIN_MS;
}

/** Chronological entries → rows with day dividers, newest first (for the inverted list). */
function buildRows(messages: ML.DmMessage[], pending: PendingDm[], otherLastReadAt: string | null, t: TFunction): Row[] {
  const entries: Entry[] = [
    ...messages.map((m) => ({ own: m.isOwn, createdAt: m.createdAt, msg: m })),
    ...pending.map((p) => ({ own: true, createdAt: p.createdAt, p })),
  ];
  let lastOwnId: string | null = null;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m?.isOwn && !m.deleted) {
      lastOwnId = m.id;
      break;
    }
  }
  const rows: Row[] = [];
  entries.forEach((e, i) => {
    const prev = entries[i - 1];
    const next = entries[i + 1];
    if (!prev || dayKey(prev.createdAt) !== dayKey(e.createdAt)) rows.push({ kind: "day", key: `day-${dayKey(e.createdAt)}`, label: dayLabel(e.createdAt, undefined, t) });
    const joinedAbove = joined(prev, e);
    const joinedBelow = joined(e, next);
    if (e.msg) {
      const m = e.msg;
      const receipt = m.id === lastOwnId ? (otherLastReadAt && otherLastReadAt >= m.createdAt ? t("mobile.messages.receiptSeen", "Seen") : t("mobile.messages.receiptSent", "Sent")) : null;
      rows.push({ kind: "msg", key: m.id, msg: m, joinedAbove, joinedBelow, receipt });
    } else if (e.p) {
      rows.push({ kind: "pending", key: e.p.tempId, p: e.p, joinedAbove, joinedBelow });
    }
  });
  return rows.reverse();
}

/** Someone counts as "Active now" when they wrote or read within this window. */
const ACTIVE_MS = 5 * 60_000;

export default function DmThreadScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const { userId = "", name: nameParam } = useLocalSearchParams<{ userId: string; name?: string }>();
  const dm = useDmThread(userId);
  const accept = useAcceptDm(userId);
  const decline = useDeclineDm(userId);
  const del = useDeleteDm(userId);
  const act = useDmConversationAction();
  const [text, setText] = useState("");
  const [menuFor, setMenuFor] = useState<ML.DmMessage | null>(null);
  const [reportId, setReportId] = useState<string | null>(null);
  const [threadMenu, setThreadMenu] = useState(false);
  const { confirmBlock } = useConfirmBlock();

  const thread = dm.thread;
  const other = thread?.other;
  const name = other?.name ?? nameParam ?? t("mobile.messages.memberFallback", "Member");
  const notFound = isApiError(dm.query.error) && dm.query.error.status === 404;

  const rows = useMemo(() => buildRows(dm.messages, dm.pending, thread?.otherLastReadAt ?? null, t), [dm.messages, dm.pending, thread?.otherLastReadAt, t]);
  const theyReplied = dm.messages.some((m) => !m.isOwn);
  // Last sign of life we know of: their newest message or when they last read the chat.
  const lastSeen = useMemo(() => {
    let at = thread?.otherLastReadAt ?? null;
    for (const m of dm.messages) if (!m.isOwn && (!at || m.createdAt > at)) at = m.createdAt;
    return at;
  }, [dm.messages, thread?.otherLastReadAt]);

  const onChangeText = useCallback(
    (v: string) => {
      setText(v);
      if (v.trim()) dm.pingTyping();
    },
    [dm],
  );

  const onSend = useCallback(
    (v: string, image: Parameters<typeof dm.send>[1]) => {
      dm.send(v, image);
      setText("");
    },
    [dm],
  );

  const onDecline = async () => {
    const conversationId = dm.conversationId;
    if (!conversationId) return;
    const ok = await confirmAction({
      title: t("mobile.messages.declineConfirmTitle", "Decline {name}'s request?", { name }),
      message: t("mobile.messages.declineConfirmMessage", "The chat leaves your messages, and new ones from them stay hidden. They aren't told."),
      confirmText: t("mobile.messages.decline", "Decline"),
      destructive: true,
    });
    if (!ok) return;
    decline.mutate({ conversationId });
    if (router.canGoBack()) router.back();
    else router.replace("/messages");
  };

  const leaveThread = () => (router.canGoBack() ? router.back() : router.replace("/messages"));

  const onBlock = async () => {
    const ok = await confirmBlock(userId, name);
    if (!ok) return;
    // A request from someone you block also leaves your requests.
    if (thread?.isRequest && dm.conversationId) decline.mutate({ conversationId: dm.conversationId });
    leaveThread();
  };

  const onDelete = async (m: ML.DmMessage) => {
    const ok = await confirmAction({
      title: t("mobile.messages.deleteConfirmTitle", "Delete this message?"),
      message: t("mobile.messages.deleteConfirmMessage", "{name} will see “This message was deleted” instead.", { name }),
      confirmText: t("mobile.messages.delete", "Delete"),
      destructive: true,
    });
    if (ok) del.mutate(m);
  };

  const menuActions: SheetAction[] = menuFor
    ? [
        ...(menuFor.body
          ? [
              {
                label: t.msg(copyLabel),
                icon: "content-copy" as const,
                onPress: () => {
                  void copyText(menuFor.body).then((r) => {
                    if (r === "copied") toast(t("mobile.messages.copied", "Copied to clipboard."), "success");
                    else if (r === "failed") toast(t("mobile.messages.copyFailed", "Couldn't copy that message."), "error");
                  });
                },
              },
            ]
          : []),
        ...(menuFor.isOwn
          ? [{ label: t("mobile.messages.delete", "Delete"), hint: t("mobile.messages.deleteHint", "Removes it for both of you"), icon: "delete-outline" as const, destructive: true, onPress: () => void onDelete(menuFor) }]
          : [{ label: t("mobile.feed.reportThisMessage", "Report this message"), icon: "flag" as const, onPress: () => setReportId(menuFor.id) }]),
      ]
    : [];

  const renderItem = ({ item }: { item: Row }) => {
    if (item.kind === "day") return <DayDivider label={item.label} />;
    if (item.kind === "pending") {
      const p = item.p;
      return (
        <MessageBubble
          content={{ body: p.body, image: p.imageUrl ?? p.image?.uri ?? null, deleted: false, createdAt: p.createdAt }}
          own
          joinedAbove={item.joinedAbove}
          joinedBelow={item.joinedBelow}
          sending={p.status === "sending"}
          failed={p.status === "failed" ? (p.error ?? t("mobile.messages.sendFailed", "Couldn't send.")) : null}
          onRetry={() => dm.retry(p.tempId)}
          onDiscard={() => dm.discard(p.tempId)}
          otherName={name}
        />
      );
    }
    const m = item.msg;
    const hasActions = !m.deleted;
    return (
      <MessageBubble
        content={{ body: m.body, image: m.imageUrl, deleted: m.deleted, createdAt: m.createdAt }}
        own={m.isOwn}
        joinedAbove={item.joinedAbove}
        joinedBelow={item.joinedBelow}
        receipt={item.receipt}
        onLongPress={hasActions ? () => setMenuFor(m) : undefined}
        otherName={name}
      />
    );
  };

  const gutter = usePageGutter();
  let body: ReactNode;
  if (dm.query.isPending) {
    body = (
      <View style={{ paddingHorizontal: gutter, paddingTop: spacing.lg, gap: spacing.sm }}>
        <SkeletonRow />
        <SkeletonRow />
      </View>
    );
  } else if (!thread) {
    body = (
      <View style={{ flex: 1, paddingHorizontal: gutter, justifyContent: "center" }}>
        {notFound ? (
          <EmptyState
            emoji="🔍"
            title={t("mobile.messages.notFoundTitle", "This member isn't available")}
            message={t("mobile.messages.notFoundMessage", "The account may have been closed, or the link is wrong.")}
            actionLabel={t("mobile.messages.goBack", "Go back")}
            onAction={() => router.back()} />
        ) : (
          <ErrorView error={dm.query.error} onRetry={() => void dm.query.refetch()} />
        )}
      </View>
    );
  } else if (rows.length === 0) {
    body = (
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: gutter }} keyboardShouldPersistTaps="handled">
        {thread.blocked ? (
          <EmptyState emoji="🚫" title={t("mobile.messages.blockedEmptyTitle", "No messages")} message={t("mobile.messages.blockedEmptyMessage", "You can't message this member.")} />
        ) : (
          <ThreadOpeners name={name.split(" ")[0] ?? name} onPick={setText} />
        )}
      </ScrollView>
    );
  } else {
    body = (
      <FlatList
        inverted
        data={rows}
        keyExtractor={(r) => r.key}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: gutter, paddingVertical: spacing.md }}
        ListHeaderComponent={dm.otherTyping ? <TypingBubble name={name.split(" ")[0] ?? name} /> : undefined}
        ListFooterComponent={
          dm.query.isFetchingNextPage ? (
            <LoadingMore />
          ) : !dm.query.hasNextPage && dm.messages.length > 0 ? (
            <AppText variant="caption" tone="subtle" align="center" style={{ marginVertical: spacing.lg }}>
              {t("mobile.messages.beginning", "This is the beginning of your chat with {name}", { name })}
            </AppText>
          ) : undefined
        }
        onEndReached={dm.fetchOlder}
        onEndReachedThreshold={0.3}
      />
    );
  }

  const onDeleteConversation = async () => {
    const conversationId = dm.conversationId;
    if (!conversationId) return;
    const ok = await confirmAction({
      title: t("mobile.messages.clearConfirmTitle", "Delete this conversation?"),
      message: t("mobile.messages.clearConfirmMessage", "It's deleted for you only — {name} keeps their copy. If they write again, the chat comes back with just the new messages.", { name }),
      confirmText: t("mobile.messages.delete", "Delete"),
      destructive: true,
    });
    if (!ok) return;
    act.mutate({ conversationId, otherId: userId, action: { kind: "clear" } }, { onSuccess: leaveThread });
  };

  const cid = dm.conversationId;
  const conversationActions: SheetAction[] =
    cid && thread
      ? [
          thread.muted
            ? { label: t("mobile.messages.unmute", "Unmute"), icon: "volume-up", onPress: () => act.mutate({ conversationId: cid, otherId: userId, action: { kind: "mute", muted: false } }) }
            : {
                label: t("mobile.messages.mute", "Mute notifications"),
                hint: t("mobile.messages.muteHint", "No notifications from this chat. It still shows as unread."),
                icon: "volume-off",
                onPress: () => act.mutate({ conversationId: cid, otherId: userId, action: { kind: "mute", muted: true } }),
              },
          ...(thread.isAccepted && !thread.isRequest
            ? [
                thread.archived
                  ? { label: t("mobile.messages.unarchive", "Move to chats"), icon: "undo" as const, onPress: () => act.mutate({ conversationId: cid, otherId: userId, action: { kind: "archive", archived: false } }) }
                  : {
                      label: t("mobile.messages.archive", "Archive"),
                      hint: t("mobile.messages.archiveHint", "Tidied away until a new message arrives."),
                      icon: "archive" as const,
                      onPress: () => act.mutate({ conversationId: cid, otherId: userId, action: { kind: "archive", archived: true } }),
                    },
              ]
            : []),
          {
            label: t("mobile.messages.deleteConversation", "Delete conversation"),
            hint: t("mobile.messages.deleteConversationHint", "For you only"),
            icon: "delete-outline",
            destructive: true,
            onPress: () => void onDeleteConversation(),
          },
        ]
      : [];

  const threadActions: SheetAction[] = [
    { label: t("mobile.messages.viewProfile", "View profile"), icon: "person-outline", onPress: () => router.push(`/u/${userId}`) },
    ...conversationActions,
    ...(thread && !thread.blocked ? [{ label: t("mobile.messages.blockName", "Block {name}", { name }), icon: "block" as const, destructive: true, onPress: () => void onBlock() }] : []),
  ];

  const sheets = (
    <>
      <ActionSheet visible={!!menuFor} title={t("mobile.messages.sheetTitle", "Message")} actions={menuActions} onClose={() => setMenuFor(null)} />
      <ActionSheet visible={threadMenu} title={name} actions={threadActions} onClose={() => setThreadMenu(false)} />
      <ReportSheet
        visible={!!reportId}
        title={t("mobile.feed.reportThisMessage", "Report this message")}
        onClose={() => setReportId(null)}
        onSubmit={(b) => sendReport("DIRECT_MESSAGE", reportId ?? "", b)}
      />
    </>
  );

  // An incoming request gets its own page: who they are, their note, Accept / Decline / Block.
  if (thread?.isRequest && dm.conversationId) {
    return (
      <View style={{ flex: 1, backgroundColor: "transparent" }}>
        <RequestView
          userId={userId}
          name={name}
          avatar={other?.avatar ?? null}
          messages={dm.messages}
          busy={accept.isPending || decline.isPending}
          onAccept={() => {
            if (dm.conversationId) accept.mutate({ conversationId: dm.conversationId });
          }}
          onDecline={() => void onDecline()}
          onBlock={() => void onBlock()}
        />
        {sheets}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: "transparent" }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ThreadHeader userId={userId} name={name} avatar={other?.avatar ?? null} typing={dm.otherTyping} lastSeen={lastSeen} onMenu={() => setThreadMenu(true)} />
      {thread && !thread.blocked && !thread.isRequest && !theyReplied && (dm.messages.length > 0 || dm.pending.length > 0) ? <PendingRequestNotice name={name} /> : null}
      <View style={{ flex: 1 }}>{body}</View>
      {thread ? thread.blocked ? <BlockedNotice /> : <Composer value={text} onChangeText={onChangeText} onSend={onSend} otherName={name.split(" ")[0] ?? name} /> : null}
      {sheets}
    </KeyboardAvoidingView>
  );
}

function ThreadHeader({
  userId,
  name,
  avatar,
  typing,
  lastSeen,
  onMenu,
}: {
  userId: string;
  name: string;
  avatar: string | null;
  typing: boolean;
  lastSeen: string | null;
  onMenu: () => void;
}) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const active = typing || (!!lastSeen && Date.now() - new Date(lastSeen).getTime() < ACTIVE_MS);
  const status = typing
    ? t("mobile.messages.typingShort", "typing…")
    : active
      ? t("mobile.messages.activeNow", "Active now")
      : lastSeen
        ? t("mobile.messages.activeAgo", "Active {time} ago", { time: timeAgo(lastSeen) })
        : null;
  return (
    <View style={{ paddingTop: insets.top + spacing.md, paddingBottom: spacing.sm, paddingHorizontal: gutter }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 44 }}>
        <IconButton icon="chevron-left" label={t("mobile.messages.goBack", "Go back")} tone="glass" onPress={() => (router.canGoBack() ? router.back() : router.replace("/messages"))} />
        <Pressable
          onPress={() => router.push(`/u/${userId}`)}
          accessibilityRole="button"
          accessibilityLabel={[t("mobile.messages.profileA11y", "{name}'s profile", { name }), status].filter(Boolean).join(", ")}
          accessibilityHint={t("mobile.messages.profileHint", "Opens their profile")}
          style={({ pressed }) => ({ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 44, opacity: pressed ? 0.7 : 1 })}
        >
          <Avatar uri={avatar} name={name} size={40} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText style={{ fontSize: 16.5, lineHeight: 22, fontWeight: "700" }} accessibilityRole="header">
              {name}
            </AppText>
            {status ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }} accessibilityLiveRegion="polite">
                {active ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success }} /> : null}
                <AppText style={{ flexShrink: 1, fontSize: 13.5, lineHeight: 18, color: active ? colors.success : colors.textMuted }}>{status}</AppText>
              </View>
            ) : null}
          </View>
        </Pressable>
        <Pressable
          onPress={onMenu}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.messages.threadMenuA11y", "More options")}
          hitSlop={hitSlopFor(32)}
          style={({ pressed }) => ({ width: 32, height: 32, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
        >
          <Icon name="more-horiz" size={22} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );
}
