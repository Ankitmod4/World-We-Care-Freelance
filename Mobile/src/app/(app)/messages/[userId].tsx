import { useCallback, useMemo, useState, type ReactNode } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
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
  RequestBanner,
  ThreadOpeners,
  TypingBubble,
  useAcceptDm,
  useDeclineDm,
  useDeleteDm,
  useDmThread,
  type PendingDm,
} from "@/features/messages";
import { isApiError } from "@/lib/api";
import { useT, type TFunction } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, useArea, usePageColor, usePageGround, useTheme } from "@/theme";
import { AppText, Avatar, EmptyState, ErrorView, IconButton, LoadingMore, LoadingView, toast, usePageGutter } from "@/ui";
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

export default function DmThreadScreen() {
  const { spacing } = useTheme();
  const ground = usePageGround();
  const t = useT();
  const a = useArea("messages");
  const { userId = "", name: nameParam } = useLocalSearchParams<{ userId: string; name?: string }>();
  const dm = useDmThread(userId);
  const accept = useAcceptDm(userId);
  const decline = useDeclineDm(userId);
  const del = useDeleteDm(userId);
  const [text, setText] = useState("");
  const [menuFor, setMenuFor] = useState<ML.DmMessage | null>(null);
  const [reportId, setReportId] = useState<string | null>(null);

  const thread = dm.thread;
  const other = thread?.other;
  const name = other?.name ?? nameParam ?? t("mobile.messages.memberFallback", "Member");
  const notFound = isApiError(dm.query.error) && dm.query.error.status === 404;

  const rows = useMemo(() => buildRows(dm.messages, dm.pending, thread?.otherLastReadAt ?? null, t), [dm.messages, dm.pending, thread?.otherLastReadAt, t]);
  const theyReplied = dm.messages.some((m) => !m.isOwn);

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
    body = <LoadingView />;
  } else if (!thread) {
    body = (
      <View style={{ flex: 1, paddingHorizontal: gutter, justifyContent: "center" }}>
        {notFound ? (
          <EmptyState
            emoji="🔍"
            title={t("mobile.messages.notFoundTitle", "This member isn't available")}
            message={t("mobile.messages.notFoundMessage", "The account may have been closed, or the link is wrong.")}
            color={a.color}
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
          <EmptyState emoji="🚫" title={t("mobile.messages.blockedEmptyTitle", "No messages")} message={t("mobile.messages.blockedEmptyMessage", "You can't message this member.")} color={a.color} />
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

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: ground }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ThreadHeader userId={userId} name={name} avatar={other?.avatar ?? null} typing={dm.otherTyping} />
      {thread?.isRequest && dm.conversationId ? (
        <RequestBanner
          name={name}
          busy={accept.isPending || decline.isPending}
          onAccept={() => {
            if (dm.conversationId) accept.mutate({ conversationId: dm.conversationId });
          }}
          onDecline={() => void onDecline()}
        />
      ) : null}
      {thread && !thread.blocked && !thread.isRequest && !theyReplied && (dm.messages.length > 0 || dm.pending.length > 0) ? <PendingRequestNotice name={name} /> : null}
      <View style={{ flex: 1 }}>{body}</View>
      {thread ? thread.blocked ? <BlockedNotice /> : <Composer value={text} onChangeText={onChangeText} onSend={onSend} otherName={name.split(" ")[0] ?? name} /> : null}
      <ActionSheet visible={!!menuFor} title={t("mobile.messages.sheetTitle", "Message")} actions={menuActions} onClose={() => setMenuFor(null)} />
      <ReportSheet
        visible={!!reportId}
        title={t("mobile.feed.reportThisMessage", "Report this message")}
        onClose={() => setReportId(null)}
        onSubmit={(b) => sendReport("DIRECT_MESSAGE", reportId ?? "", b)}
      />
    </KeyboardAvoidingView>
  );
}

function ThreadHeader({ userId, name, avatar, typing }: { userId: string; name: string; avatar: string | null; typing: boolean }) {
  const { colors, spacing, typography } = useTheme();
  const colored = usePageColor();
  const t = useT();
  const a = useArea("messages");
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  return (
    <View style={{ paddingTop: insets.top + spacing.sm, paddingBottom: spacing.md, paddingHorizontal: gutter }}>
      {colored ? null : (
        <LinearGradient
          colors={[alpha(a.color, "40"), alpha(a.second, "1F"), alpha(colors.ground, "00")]}
          locations={[0, 0.6, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.7, y: 1 }}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
          pointerEvents="none"
        />
      )}
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 44 }}>
        <IconButton icon="arrow-back" label={t("mobile.messages.goBack", "Go back")} tone="glass" onPress={() => (router.canGoBack() ? router.back() : router.replace("/messages"))} />
        <Pressable
          onPress={() => router.push(`/u/${userId}`)}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.messages.profileA11y", "{name}'s profile", { name })}
          accessibilityHint={t("mobile.messages.profileHint", "Opens their profile")}
          style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44, opacity: pressed ? 0.7 : 1 })}
        >
          <Avatar uri={avatar} name={name} size={40} color={a.color} ringColor={alpha(a.color, "88")} />
          <View style={{ flex: 1 }}>
            <AppText style={[typography.section]} accessibilityRole="header">
              {name}
            </AppText>
            <AppText variant="caption" style={{ color: typing ? a.text : colors.textMuted, fontWeight: typing ? "700" : "400" }}>
              {typing ? t("mobile.messages.typingShort", "typing…") : t("mobile.messages.tapProfile", "Tap to view profile")}
            </AppText>
          </View>
        </Pressable>
      </View>
    </View>
  );
}
