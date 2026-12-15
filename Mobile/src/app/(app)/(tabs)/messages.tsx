import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { router, Tabs, useFocusEffect } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/features/auth";
import { RoomCard, useChatRooms } from "@/features/chat";
import { ConversationRow, dmKeys, MessagesEmpty, RowDivider, useDmConversations, useDmUnreadCounts } from "@/features/messages";
import { useT } from "@/lib/i18n";
import { Button, EmptyState, ErrorView, PageList, SegmentedControl, SkeletonRow } from "@/ui";
import type { MessagingLive as ML } from "@/types/api-types";

type Box = "primary" | "rooms" | "requests";
type Row = { kind: "dm"; key: string; c: ML.DmConversationSummary } | { kind: "room"; key: string; room: ML.ChatRoomSummary };

/** Inbox: Chats (1:1 + your rooms) | Rooms | Requests, divided rows, "+" for a new message. */
export default function MessagesScreen() {
  const t = useT();
  const qc = useQueryClient();
  const meId = useSession((s) => s.user?.id);
  const [box, setBox] = useState<Box>("primary");

  const primary = useDmConversations("primary");
  const requests = useDmConversations("requests");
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
    const dms = (box === "requests" ? requests.data : primary.data) ?? [];
    const dmRows: Row[] = dms.map((c) => ({ kind: "dm", key: c.id, c }));
    const roomRows: Row[] = myRooms.map((room) => ({ kind: "room", key: `room-${room.id}`, room }));
    if (box === "requests") return dmRows;
    if (box === "rooms") return roomRows;
    return [...dmRows, ...roomRows];
  }, [box, primary.data, requests.data, myRooms]);

  const list = box === "requests" ? requests : box === "rooms" ? rooms : primary;
  const pending = list.isPending || (box === "primary" && rooms.isPending);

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
        }
        data={pending ? [] : rows}
        keyExtractor={(r) => r.key}
        renderItem={({ item }) =>
          item.kind === "dm" ? (
            <ConversationRow conversation={item.c} meId={meId} onPress={openThread} />
          ) : (
            <RoomCard room={item.room} showDot={false} onPress={() => router.push({ pathname: "/chatrooms/[slug]", params: { slug: item.room.slug } })} />
          )
        }
        ItemSeparatorComponent={RowDivider}
        ListFooterComponent={
          box === "rooms" && !pending && rows.length > 0 ? (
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
          if (box === "primary") void rooms.refetch();
        }}
      />
    </>
  );
}
