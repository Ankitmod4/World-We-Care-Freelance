/**
 * Who's here 👥 — GET /api/user/chatrooms/[slug]/members (ACTIVE members, ≤ 200).
 * Moderators first (sorted on the device; the API's enum sort puts them last).
 * Leave room: POST …/leave after a confirm, then back to the room list.
 * 403 { locked: true } → join first.
 */
import { useMemo } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { isLockedError, plural, roomTitle, useChatMembers, useChatRoom, useJoinRoom, useLeaveRoom } from "@/features/chat";
import { useSession } from "@/features/auth";
import { confirmAction } from "@/lib/utils/confirm";
import { useArea, useTheme } from "@/theme";
import { AppText, Avatar, Button, EmptyState, ErrorView, GroupHeading, Icon, LoadingView, PageList, StatusPill, toast } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";

type Row = { kind: "heading"; key: string; label: string; count: number } | { kind: "member"; key: string; m: M.ChatMember };

export default function RoomMembers() {
  const { slug: raw } = useLocalSearchParams<{ slug: string }>();
  const slug = typeof raw === "string" ? raw : "";
  const { colors, spacing } = useTheme();
  const a = useArea("chat");
  const me = useSession((s) => s.user);
  const room = useChatRoom(slug);
  const r = room.data;
  const members = useChatMembers(slug, !!r?.canRead);
  const join = useJoinRoom(slug);
  const leave = useLeaveRoom(slug);

  const rows = useMemo<Row[]>(() => {
    const list = members.data ?? [];
    const mods = list.filter((m) => m.role === "MODERATOR");
    const rest = list.filter((m) => m.role !== "MODERATOR");
    const out: Row[] = [];
    if (mods.length) {
      out.push({ kind: "heading", key: "h-mod", label: "Moderators", count: mods.length });
      mods.forEach((m) => out.push({ kind: "member", key: m.userId, m }));
    }
    if (rest.length) {
      out.push({ kind: "heading", key: "h-mem", label: "Members", count: rest.length });
      rest.forEach((m) => out.push({ kind: "member", key: m.userId, m }));
    }
    return out;
  }, [members.data]);

  const onLeave = async () => {
    if (!r) return;
    const ok = await confirmAction({
      title: `Leave ${r.name}?`,
      message: r.tier === "PUBLIC" ? "It leaves “Your rooms” and you stop getting unread counts. You can rejoin any time." : "You won't be able to read this room until you join again.",
      confirmText: "Leave",
      cancelText: "Stay",
      destructive: true,
    });
    if (!ok) return;
    leave.mutate(undefined, {
      onSuccess: () => {
        toast(`You left ${r.name}.`, "success");
        router.dismissTo("/chatrooms");
      },
    });
  };

  const locked = !!r && (!r.canRead || isLockedError(members.error));

  const intro =
    r?.isMember ? (
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
          {r.isModerator ? "You're a moderator here 🛡️" : "You're a member of this room."}
        </AppText>
        <Button title="Leave room" icon="logout" variant="danger" size="sm" loading={leave.isPending} loadingTitle="Leaving…" onPress={() => void onLeave()} />
      </View>
    ) : null;

  return (
    <PageList<Row>
      area="chat"
      title="Who's here 👥"
      subtitle={r ? `${roomTitle(r)} · ${plural(r.memberCount, "member")}` : undefined}
      intro={intro}
      data={locked ? [] : rows}
      keyExtractor={(x) => x.key}
      refreshing={members.isRefetching}
      onRefresh={r?.canRead ? () => void members.refetch() : undefined}
      renderItem={({ item }) =>
        item.kind === "heading" ? (
          <View style={{ paddingTop: spacing.md, paddingBottom: spacing.xs }}>
            <GroupHeading label={item.label} count={item.count} color={a.text} />
          </View>
        ) : (
          <Pressable
            onPress={() => router.push({ pathname: "/u/[id]", params: { id: item.m.userId } })}
            accessibilityRole="button"
            accessibilityLabel={`${item.m.userName}${item.m.role === "MODERATOR" ? ", moderator" : ""}${item.m.userId === me?.id ? ", you" : ""}. Open profile`}
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 56, paddingVertical: spacing.xs, opacity: pressed ? 0.7 : 1 })}
          >
            <Avatar uri={item.m.userAvatar} name={item.m.userName} size={40} color={a.strong} ringColor={item.m.role === "MODERATOR" ? a.color : undefined} />
            <View style={{ flex: 1, gap: spacing.xxs }}>
              <AppText variant="label" numberOfLines={1}>
                {item.m.userName}
                {item.m.userId === me?.id ? " (you)" : ""}
              </AppText>
              {item.m.role === "MODERATOR" ? <StatusPill label="🛡️ Moderator" color={a.text} /> : null}
            </View>
            <Icon name="chevron-right" size={20} color={colors.textSubtle} />
          </Pressable>
        )
      }
      ListEmptyComponent={
        room.isPending || (r?.canRead && members.isPending) ? (
          <LoadingView />
        ) : room.isError ? (
          <ErrorView error={room.error} onRetry={() => void room.refetch()} />
        ) : locked ? (
          r?.banned ? (
            <EmptyState emoji="🔒" title="Members are private" message="You can't join this room." color={a.color} />
          ) : (
            <EmptyState emoji="🔒" title="Join to see who's here" message="Only members can see the roster of this room." color={a.color} actionLabel={join.isPending ? "Joining…" : "Join room"} onAction={() => join.mutate()} />
          )
        ) : members.isError ? (
          <ErrorView error={members.error} onRetry={() => void members.refetch()} />
        ) : (
          <EmptyState emoji="🌱" title="No members yet" message="Be the first — say hello in the room." color={a.color} actionLabel="Back to the room" onAction={() => router.back()} />
        )
      }
    />
  );
}
