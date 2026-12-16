import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { router, Tabs, useFocusEffect } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/features/auth";
import { RoomCard, useChatRooms } from "@/features/chat";
import { ActionSheet, type SheetAction } from "@/features/feed/components/ActionSheet";
import { ConversationRow, dmKeys, MessagesEmpty, RowDivider, useDmConversationAction, useDmConversations, useDmSearch, useDmUnreadCounts } from "@/features/messages";
import { useDebounced } from "@/features/search";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { Button, EmptyState, ErrorView, PageList, SearchField, SegmentedControl, SkeletonRow } from "@/ui";
import type { MessagingLive as ML } from "@/types/api-types";

type Box = "primary" | "rooms" | "requests" | "archived";
type Row =
  | { kind: "dm"; key: string; c: ML.DmConversationSummary; preview?: string }
  | { kind: "room"; key: string; room: ML.ChatRoomSummary };

/**
 * Inbox: Chats (1:1 + your rooms) | Rooms | Requests, divided rows, "+" for a new message.
 * A search box finds conversations by name or message text; "Archived chats" opens the
 * Archived list; long-press a chat for Mute, Archive or Delete conversation.
 */
export default function MessagesScreen() {
  const t = useT();
  const qc = useQueryClient();
  const meId = useSession((s) => s.user?.id);
  const [box, setBox] = useState<Box>("primary");
  const [text, setText] = useState("");
  const q = useDebounced(text.trim(), 300);
  const searching = q.length >= 2;
  const found = useDmSearch(q);
  const [options, setOptions] = useState<ML.DmConversationSummary | null>(null);
  const act = useDmConversationAction();

  const primary = useDmConversations("primary");
  const requests = useDmConversations("requests");
  const archived = useDmConversations("archived", box === "archived");
  const rooms = useChatRooms();
  const unread = useDmUnreadCounts();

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

  const myRooms = useMemo(() => (rooms.data ?? []).filter((r) => r.isMember), [rooms.data]);
  const requestCount = requests.data?.length ?? unread.data?.requests ?? 0;
  const chatUnread = unread.data?.inbox ?? 0;
  const roomUnread = myRooms.reduce((s, r) => s + (r.unread > 0 ? 1 : 0), 0);

  const rows = useMemo<Row[]>(() => {
    if (searching) {
      return (found.data ?? []).map((h) => ({
        kind: "dm" as const,
        key: `s-${h.conversation.id}`,
        c: h.conversation,
        preview: h.message ? (h.message.isOwn ? t("mobile.messages.previewYou", "You: {text}", { text: h.message.body }) : h.message.body) : undefined,
      }));
    }
    const dms = (box === "requests" ? requests.data : box === "archived" ? archived.data : primary.data) ?? [];
    const dmRows: Row[] = dms.map((c) => ({ kind: "dm", key: c.id, c }));
    const roomRows: Row[] = myRooms.map((room) => ({ kind: "room", key: `room-${room.id}`, room }));
    if (box === "requests" || box === "archived") return dmRows;
    if (box === "rooms") return roomRows;
    return [...dmRows, ...roomRows];
  }, [searching, found.data, box, primary.data, requests.data, archived.data, myRooms, t]);

  const list = searching ? found : box === "requests" ? requests : box === "archived" ? archived : box === "rooms" ? rooms : primary;
  const pending = searching ? found.isPending : list.isPending || (box === "primary" && rooms.isPending);

  const onDeleteConversation = useCallback(
    async (c: ML.DmConversationSummary) => {
      const ok = await confirmAction({
        title: t("mobile.messages.clearConfirmTitle", "Delete this conversation?"),
        message: t("mobile.messages.clearConfirmMessage", "It's deleted for you only — {name} keeps their copy. If they write again, the chat comes back with just the new messages.", { name: c.otherName }),
        confirmText: t("mobile.messages.delete", "Delete"),
        destructive: true,
      });
      if (ok) act.mutate({ conversationId: c.id, otherId: c.otherId, action: { kind: "clear" } });
    },
    [act, t],
  );

  const optionActions: SheetAction[] = options
    ? [
        options.muted
          ? { label: t("mobile.messages.unmute", "Unmute"), icon: "volume-up", onPress: () => act.mutate({ conversationId: options.id, otherId: options.otherId, action: { kind: "mute", muted: false } }) }
          : {
              label: t("mobile.messages.mute", "Mute notifications"),
              hint: t("mobile.messages.muteHint", "No notifications from this chat. It still shows as unread."),
              icon: "volume-off",
              onPress: () => act.mutate({ conversationId: options.id, otherId: options.otherId, action: { kind: "mute", muted: true } }),
            },
        ...(options.isAccepted
          ? [
              options.archived
                ? { label: t("mobile.messages.unarchive", "Move to chats"), icon: "undo" as const, onPress: () => act.mutate({ conversationId: options.id, otherId: options.otherId, action: { kind: "archive", archived: false } }) }
                : {
                    label: t("mobile.messages.archive", "Archive"),
                    hint: t("mobile.messages.archiveHint", "Tidied away until a new message arrives."),
                    icon: "archive" as const,
                    onPress: () => act.mutate({ conversationId: options.id, otherId: options.otherId, action: { kind: "archive", archived: true } }),
                  },
            ]
          : []),
        {
          label: t("mobile.messages.deleteConversation", "Delete conversation"),
          hint: t("mobile.messages.deleteConversationHint", "For you only"),
          icon: "delete-outline",
          destructive: true,
          onPress: () => void onDeleteConversation(options),
        },
      ]
    : [];

  const openThread = useCallback((c: ML.DmConversationSummary) => {
    router.push({ pathname: "/messages/[userId]", params: { userId: c.otherId, name: c.otherName } });
  }, []);

  return (
    <>
      <Tabs.Screen options={{ headerShown: false }} />
      <PageList<Row>
        area="messages"
        title={t("mobile.messages.title", "Messages")}
        back={false}
        menu
        action={{ label: t("mobile.messages.newMessage", "New message"), icon: "add", onPress: () => router.push("/messages/new") }}
        controls={
          <View style={{ gap: 12 }}>
            <SearchField
              value={text}
              onChangeText={setText}
              label={t("mobile.messages.searchLabel", "Search your messages")}
              placeholder={t("mobile.messages.searchChats", "Search names and messages")}
            />
            {searching ? null : box === "archived" ? (
              <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <Button title={t("mobile.messages.backToChats", "Back to chats")} icon="chevron-left" variant="ghost" size="sm" onPress={() => setBox("primary")} />
              </View>
            ) : (
              <>
                <SegmentedControl<Box>
                  accessibilityLabel={t("mobile.messages.boxesA11y", "Message boxes")}
                  color=""
                  value={box}
                  onChange={setBox}
                  options={[
                    { value: "primary", label: t("mobile.messages.boxChats", "Chats"), count: chatUnread > 0 ? chatUnread : undefined },
                    { value: "rooms", label: t("mobile.messages.boxRooms", "Rooms"), count: roomUnread > 0 ? roomUnread : undefined },
                    { value: "requests", label: t("mobile.messages.boxRequests", "Requests"), count: requestCount > 0 ? requestCount : undefined },
                  ]}
                />
                {box === "primary" ? (
                  <View style={{ flexDirection: "row" }}>
                    <Button title={t("mobile.messages.archivedChats", "Archived chats")} icon="archive" variant="ghost" size="sm" onPress={() => setBox("archived")} />
                  </View>
                ) : null}
              </>
            )}
          </View>
        }
        data={pending ? [] : rows}
        keyExtractor={(r) => r.key}
        renderItem={({ item }) =>
          item.kind === "dm" ? (
            <ConversationRow conversation={item.c} meId={meId} onPress={openThread} onLongPress={setOptions} previewOverride={item.preview} />
          ) : (
            <RoomCard room={item.room} showDot={false} onPress={() => router.push({ pathname: "/chatrooms/[slug]", params: { slug: item.room.slug } })} />
          )
        }
        ItemSeparatorComponent={RowDivider}
        ListFooterComponent={
          box === "rooms" && !searching && !pending && rows.length > 0 ? (
            <View style={{ paddingTop: 16 }}>
              <Button title={t("mobile.messages.browseRooms", "Browse chat rooms")} variant="secondary" onPress={() => router.push("/chatrooms")} />
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          pending ? (
            <View style={{ gap: 8 }}>
              <SkeletonRow />
              <SkeletonRow />
              <SkeletonRow />
            </View>
          ) : list.isError ? (
            <ErrorView error={list.error} onRetry={() => void list.refetch()} />
          ) : searching ? (
            <EmptyState
              emoji="🔎"
              title={t("mobile.messages.searchNoneTitle", "Nothing for “{query}”", { query: q })}
              message={t("mobile.messages.searchNoneMessage", "No names or messages in your chats match. Try a different word.")}
            />
          ) : box === "archived" ? (
            <EmptyState
              emoji="🗂️"
              title={t("mobile.messages.archivedEmptyTitle", "Nothing archived")}
              message={t("mobile.messages.archivedEmptyMessage", "Long-press a chat to archive it. It comes back when a new message arrives.")}
            />
          ) : box === "primary" ? (
            <MessagesEmpty onStart={() => router.push("/messages/new")} onBrowse={() => router.push("/chatrooms")} />
          ) : box === "rooms" ? (
            <EmptyState
              emoji="👥"
              title={t("mobile.messages.roomsEmptyTitle", "No rooms yet")}
              message={t("mobile.messages.roomsEmptyMessage", "Join a room to talk it through with people who get it.")}
              actionLabel={t("mobile.messages.browseRooms", "Browse chat rooms")}
              onAction={() => router.push("/chatrooms")}
            />
          ) : (
            <EmptyState
              emoji="📭"
              title={t("mobile.messages.requestsEmptyTitle", "No message requests")}
              message={t("mobile.messages.requestsEmptyMessage", "When someone who isn't one of your inspirers writes to you, it waits here until you accept.")}
            />
          )
        }
        refreshing={list.isRefetching && !list.isPending}
        onRefresh={() => {
          void list.refetch();
          void unread.refetch();
          if (box === "primary" && !searching) void rooms.refetch();
        }}
      />
      <ActionSheet visible={!!options} title={options?.otherName ?? ""} actions={optionActions} onClose={() => setOptions(null)} />
    </>
  );
}
