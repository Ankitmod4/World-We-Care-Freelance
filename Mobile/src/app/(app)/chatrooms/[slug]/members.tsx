/**
 * Who's here 👥 — GET /api/user/chatrooms/[slug]/members (ACTIVE members, ≤ 200).
 * Moderators first (sorted on the device; the API's enum sort puts them last).
 * Leave room: POST …/leave after a confirm, then back to the room list.
 * 403 { locked: true } → join first.
 * Room moderators also see pending join requests (CRISIS / CAVALRY rooms):
 * GET …/requests, POST …/requests/[userId] { action: approve | decline }.
 */
import { useMemo } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { isLockedError, memberCount, roomTitle, useChatMembers, useChatRoom, useDecideJoinRequest, useJoinRequests, useJoinRoom, useLeaveRoom } from "@/features/chat";
import { useSession } from "@/features/auth";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useArea, useTheme } from "@/theme";
import { AppText, Avatar, Button, EmptyState, ErrorView, GroupHeading, Icon, LoadingView, PageList, StatusPill, toast } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";

type Row =
  | { kind: "heading"; key: string; label: string; count: number }
  | { kind: "member"; key: string; m: M.ChatMember }
  | { kind: "request"; key: string; q: M.ChatJoinRequest };

export default function RoomMembers() {
  const { slug: raw } = useLocalSearchParams<{ slug: string }>();
  const slug = typeof raw === "string" ? raw : "";
  const { colors, spacing } = useTheme();
  const t = useT();
  const a = useArea("chat");
  const me = useSession((s) => s.user);
  const room = useChatRoom(slug);
  const r = room.data;
  const members = useChatMembers(slug, !!r?.canRead);
  const join = useJoinRoom(slug);
  const leave = useLeaveRoom(slug);
  const requests = useJoinRequests(slug, !!r?.isModerator);
  const decide = useDecideJoinRequest(slug);

  const rows = useMemo<Row[]>(() => {
    const list = members.data ?? [];
    const mods = list.filter((m) => m.role === "MODERATOR");
    const rest = list.filter((m) => m.role !== "MODERATOR");
    const out: Row[] = [];
    const pending = requests.data ?? [];
    if (pending.length) {
      out.push({ kind: "heading", key: "h-req", label: t("mobile.chat.joinRequests", "Join requests"), count: pending.length });
      pending.forEach((q) => out.push({ kind: "request", key: `req-${q.userId}`, q }));
    }
    if (mods.length) {
      out.push({ kind: "heading", key: "h-mod", label: t("mobile.chat.moderators", "Moderators"), count: mods.length });
      mods.forEach((m) => out.push({ kind: "member", key: m.userId, m }));
    }
    if (rest.length) {
      out.push({ kind: "heading", key: "h-mem", label: t("mobile.chat.members", "Members"), count: rest.length });
      rest.forEach((m) => out.push({ kind: "member", key: m.userId, m }));
    }
    return out;
  }, [members.data, requests.data, t]);

  const onLeave = async () => {
    if (!r) return;
    const ok = await confirmAction({
      title: t("mobile.chat.leaveConfirmTitle", "Leave {name}?", { name: r.name }),
      message:
        r.tier === "PUBLIC"
          ? t("mobile.chat.leaveConfirmPublic", "It leaves “Your rooms” and you stop getting unread counts. You can rejoin any time.")
          : t("mobile.chat.leaveConfirmPrivate", "You won't be able to read this room until you join again."),
      confirmText: t("mobile.chat.leave", "Leave"),
      cancelText: t("mobile.chat.stay", "Stay"),
      destructive: true,
    });
    if (!ok) return;
    leave.mutate(undefined, {
      onSuccess: () => {
        toast(t("mobile.chat.leftRoom", "You left {name}.", { name: r.name }), "success");
        router.dismissTo("/chatrooms");
      },
    });
  };

  const locked = !!r && (!r.canRead || isLockedError(members.error));

  const intro =
    r?.isMember ? (
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
          {r.isModerator ? t("mobile.chat.youAreModerator", "You're a moderator here 🛡️") : t("mobile.chat.youAreMember", "You're a member of this room.")}
        </AppText>
        <Button
          title={t("mobile.chat.leaveRoom", "Leave room")}
          icon="logout"
          variant="danger"
          size="sm"
          loading={leave.isPending}
          loadingTitle={t("mobile.chat.leaving", "Leaving…")}
          onPress={() => void onLeave()}
        />
      </View>
    ) : null;

  return (
    <PageList<Row>
      area="chat"
      title={t("mobile.chat.whosHereTitle", "Who's here 👥")}
      subtitle={r ? `${roomTitle(r)} · ${memberCount(t, r.memberCount)}` : undefined}
      intro={intro}
      data={locked ? [] : rows}
      keyExtractor={(x) => x.key}
      refreshing={members.isRefetching}
      onRefresh={
        r?.canRead
          ? () => {
              void members.refetch();
              if (r.isModerator) void requests.refetch();
            }
          : undefined
      }
      renderItem={({ item }) =>
        item.kind === "request" ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 56, paddingVertical: spacing.xs }}>
            <Avatar uri={item.q.userAvatar} name={item.q.userName} size={40} color={a.strong} />
            <AppText variant="label" numberOfLines={1} style={{ flex: 1 }}>
              {item.q.userName}
            </AppText>
            <Button
              title={t("mobile.chat.approve", "Approve")}
              icon="check"
              size="sm"
              color={a.strong}
              disabled={decide.isPending}
              accessibilityLabel={t("mobile.chat.approveRequestA11y", "Approve {name}'s request to join", { name: item.q.userName })}
              onPress={() => decide.mutate({ userId: item.q.userId, action: "approve" })}
            />
            <Button
              title={t("mobile.chat.decline", "Decline")}
              size="sm"
              variant="tonal"
              color={a.color}
              textColor={a.text}
              disabled={decide.isPending}
              accessibilityLabel={t("mobile.chat.declineRequestA11y", "Decline {name}'s request to join", { name: item.q.userName })}
              onPress={() =>
                void confirmAction({
                  title: t("mobile.chat.declineConfirmTitle", "Decline {name}?", { name: item.q.userName }),
                  message: t("mobile.chat.declineConfirmMessage", "They'll be told, and can ask again later."),
                  confirmText: t("mobile.chat.decline", "Decline"),
                  destructive: true,
                }).then(
                  (ok) => ok && decide.mutate({ userId: item.q.userId, action: "decline" }),
                )
              }
            />
          </View>
        ) : item.kind === "heading" ? (
          <View style={{ paddingTop: spacing.md, paddingBottom: spacing.xs }}>
            <GroupHeading label={item.label} count={item.count} color={a.text} />
          </View>
        ) : (
          <Pressable
            onPress={() => router.push({ pathname: "/u/[id]", params: { id: item.m.userId } })}
            accessibilityRole="button"
            accessibilityLabel={
              item.m.role === "MODERATOR"
                ? item.m.userId === me?.id
                  ? t("mobile.chat.memberA11yModYou", "{name}, moderator, you. Open profile", { name: item.m.userName })
                  : t("mobile.chat.memberA11yMod", "{name}, moderator. Open profile", { name: item.m.userName })
                : item.m.userId === me?.id
                  ? t("mobile.chat.memberA11yYou", "{name}, you. Open profile", { name: item.m.userName })
                  : t("mobile.chat.memberA11y", "{name}. Open profile", { name: item.m.userName })
            }
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 56, paddingVertical: spacing.xs, opacity: pressed ? 0.7 : 1 })}
          >
            <Avatar uri={item.m.userAvatar} name={item.m.userName} size={40} color={a.strong} ringColor={item.m.role === "MODERATOR" ? a.color : undefined} />
            <View style={{ flex: 1, gap: spacing.xxs }}>
              <AppText variant="label" numberOfLines={1}>
                {item.m.userId === me?.id ? t("mobile.chat.nameYou", "{name} (you)", { name: item.m.userName }) : item.m.userName}
              </AppText>
              {item.m.role === "MODERATOR" ? <StatusPill label={t("mobile.chat.moderatorPill", "🛡️ Moderator")} color={a.text} /> : null}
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
            <EmptyState emoji="🔒" title={t("mobile.chat.membersPrivate", "Members are private")} message={t("mobile.chat.cantJoin", "You can't join this room.")} color={a.color} />
          ) : r?.requestPending ? (
            <EmptyState
              emoji="⏳"
              title={t("mobile.chat.requestPendingTitle", "Request sent — pending")}
              message={t("mobile.chat.requestPendingMembers", "A moderator will review your request. You'll see who's here once you're in.")}
              color={a.color}
            />
          ) : (
            <EmptyState
              emoji="🔒"
              title={t("mobile.chat.joinToSee", "Join to see who's here")}
              message={t("mobile.chat.joinToSeeHint", "Only members can see the roster of this room.")}
              color={a.color}
              actionLabel={join.isPending ? t("mobile.chat.sending", "Sending…") : r?.joinNeedsApproval ? t("mobile.chat.requestToJoin", "Request to join") : t("mobile.chat.joinRoom", "Join room")}
              onAction={() => join.mutate()}
            />
          )
        ) : members.isError ? (
          <ErrorView error={members.error} onRetry={() => void members.refetch()} />
        ) : (
          <EmptyState
            emoji="🌱"
            title={t("mobile.chat.noMembers", "No members yet")}
            message={t("mobile.chat.noMembersHint", "Be the first — say hello in the room.")}
            color={a.color}
            actionLabel={t("mobile.chat.backToRoom", "Back to the room")}
            onAction={() => router.back()}
          />
        )
      }
    />
  );
}
