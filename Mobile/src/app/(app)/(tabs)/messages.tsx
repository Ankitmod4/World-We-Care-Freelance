import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { router, Tabs, useFocusEffect } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/features/auth";
import { ChatRoomsCard, ConversationRow, dmKeys, useDmConversations, useDmUnreadCounts } from "@/features/messages";
import { useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { EmptyState, ErrorView, LoadingView, PageList, SegmentedControl } from "@/ui";
import type { MessagingLive as ML } from "@/types/api-types";

type Box = ML.DmBox;

/** Inbox: Chats | Requests, conversation rows, new-message action, chat rooms shortcut. */
export default function MessagesScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("messages");
  const qc = useQueryClient();
  const meId = useSession((s) => s.user?.id);
  const [box, setBox] = useState<Box>("primary");

  const primary = useDmConversations("primary");
  const requests = useDmConversations("requests");
  const unread = useDmUnreadCounts();
  const list = box === "primary" ? primary : requests;

  // Lists are not polled (each row costs a count query); refresh them when you come back…
  useFocusEffect(
    useCallback(() => {
      void qc.invalidateQueries({ queryKey: dmKeys.lists });
    }, [qc]),
  );
  // …and whenever the polled badge totals change.
  const badgeKey = unread.data ? `${unread.data.inbox}:${unread.data.requests}` : null;
  const lastBadge = useRef<string | null>(null);
  useEffect(() => {
    if (!badgeKey) return;
    if (lastBadge.current !== null && lastBadge.current !== badgeKey) void qc.invalidateQueries({ queryKey: dmKeys.lists });
    lastBadge.current = badgeKey;
  }, [badgeKey, qc]);

  const requestCount = requests.data?.length ?? unread.data?.requests ?? 0;
  const chatUnread = unread.data?.inbox ?? 0;

  const openThread = useCallback((c: ML.DmConversationSummary) => {
    router.push({ pathname: "/messages/[userId]", params: { userId: c.otherId, name: c.otherName } });
  }, []);

  const subtitle =
    chatUnread > 0
      ? t.plural("mobile.messages.inboxUnread", chatUnread, { one: "{count} chat with new messages", other: "{count} chats with new messages" })
      : requestCount > 0
        ? t.plural("mobile.messages.requestsWaiting", requestCount, { one: "{count} message request waiting", other: "{count} message requests waiting" })
        : t("mobile.messages.inboxSubtitle", "Private 1:1 conversations");

  return (
    <>
      <Tabs.Screen options={{ headerShown: false }} />
      <PageList
        area="messages"
        title={t("mobile.messages.title", "Messages ✉️")}
        subtitle={subtitle}
        back={false}
        action={{ label: t("mobile.messages.new", "New"), icon: "edit", onPress: () => router.push("/messages/new") }}
        controls={
          <SegmentedControl<Box>
            accessibilityLabel={t("mobile.messages.boxesA11y", "Message boxes")}
            color={a.strong}
            value={box}
            onChange={setBox}
            options={[
              { value: "primary", label: t("mobile.messages.boxChats", "Chats"), count: chatUnread > 0 ? chatUnread : undefined },
              { value: "requests", label: t("mobile.messages.boxRequests", "Requests"), count: requestCount > 0 ? requestCount : undefined },
            ]}
          />
        }
        intro={<ChatRoomsCard />}
        data={list.data ?? []}
        keyExtractor={(c) => c.id}
        renderItem={({ item }) => <ConversationRow conversation={item} meId={meId} onPress={openThread} />}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListEmptyComponent={
          list.isPending ? (
            <LoadingView />
          ) : list.isError ? (
            <ErrorView error={list.error} onRetry={() => void list.refetch()} />
          ) : box === "primary" ? (
            <EmptyState
              emoji="💌"
              title={t("mobile.messages.emptyTitle", "No messages yet")}
              message={t("mobile.messages.emptyMessage", "Say hi to someone from the community — a kind word goes a long way.")}
              color={a.color}
              actionLabel={t("mobile.messages.emptyAction", "Start a conversation")}
              onAction={() => router.push("/messages/new")}
            />
          ) : (
            <EmptyState
              emoji="📭"
              title={t("mobile.messages.requestsEmptyTitle", "No message requests")}
              message={t("mobile.messages.requestsEmptyMessage", "When someone you don't follow writes to you, it waits here until you accept.")}
              color={a.color}
            />
          )
        }
        refreshing={list.isRefetching && !list.isPending}
        onRefresh={() => {
          void list.refetch();
          void unread.refetch();
        }}
      />
    </>
  );
}
