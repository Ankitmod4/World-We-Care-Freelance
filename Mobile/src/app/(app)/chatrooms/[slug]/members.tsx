/**
 * Who's here 👥 — GET /api/user/chatrooms/[slug]/members (ACTIVE members, ≤ 200).
 * Moderators first (sorted on the device; the API's enum sort puts them last).
 * Leave room: POST …/leave after a confirm, then back to the room list.
 * 403 { locked: true } → join first.
 * Room moderators also see pending join requests (CRISIS / CAVALRY rooms):
 * GET …/requests, POST …/requests/[userId] { action: approve | decline }.
 * CAVALRY rooms the viewer can't join yet (joinNeedsVerification) → "Get verified".
 */
import { useMemo, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { isLockedError, memberCount, roomTitle, useChatMembers, useChatRoom, useDecideJoinRequest, useJoinRequests, useJoinRoom, useLeaveRoom } from "@/features/chat";
import { useSession } from "@/features/auth";
import { openVerification } from "@/features/cavalry";
import { InboxRow, RowDivider } from "@/features/messages";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useTheme } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, GroupHeading, PageList, SearchField, SkeletonRow, toast } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";

type Row =
  | { kind: "heading"; key: string; label: string; count?: number }
  | { kind: "member"; key: string; m: M.ChatMember; last: boolean }
  | { kind: "request"; key: string; q: M.ChatJoinRequest; last: boolean };

export default function RoomMembers() {
  const { slug: raw } = useLocalSearchParams<{ slug: string }>();
  const slug = typeof raw === "string" ? raw : "";
  const { spacing } = useTheme();
  const t = useT();
  const [q, setQ] = useState("");
  const me = useSession((s) => s.user);
  const room = useChatRoom(slug);
  const r = room.data;
  const members = useChatMembers(slug, !!r?.canRead);
  const join = useJoinRoom(slug);
  const leave = useLeaveRoom(slug);
  const requests = useJoinRequests(slug, !!r?.isModerator);
  const decide = useDecideJoinRequest(slug);

  const rows = useMemo<Row[]>(() => {
    const needle = q.trim().toLowerCase();
    const match = (name: string) => !needle || name.toLowerCase().includes(needle);
    const all = members.data ?? [];
    // Moderators first (the API sorts them last).
    const list = [...all.filter((m) => m.role === "MODERATOR"), ...all.filter((m) => m.role !== "MODERATOR")].filter((m) => match(m.userName));
    const out: Row[] = [];
    const pending = (requests.data ?? []).filter((x) => match(x.userName));
    if (pending.length) {
      out.push({ kind: "heading", key: "h-req", label: t("mobile.chat.joinRequests", "Join requests"), count: pending.length });
      pending.forEach((x, i) => out.push({ kind: "request", key: `req-${x.userId}`, q: x, last: i === pending.length - 1 }));
    }
    if (all.length) {
      out.push({ kind: "heading", key: "h-mem", label: memberCount(t, r?.memberCount ?? all.length) });
      list.forEach((m, i) => out.push({ kind: "member", key: m.userId, m, last: i === list.length - 1 }));
    }
    return out;
  }, [members.data, requests.data, t, q, r?.memberCount]);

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
    r?.canRead && !locked && (members.data?.length ?? 0) > 0 ? (
      <SearchField value={q} onChangeText={setQ} label={t("mobile.chat.searchThisRoom", "Search this room")} placeholder={t("mobile.chat.searchThisRoom", "Search this room")} />
    ) : null;

  const footer =
    r?.isMember ? (
      <View style={{ gap: spacing.sm, paddingTop: spacing.xl }}>
        <AppText variant="caption" tone="muted" align="center">
          {r.isModerator ? t("mobile.chat.youAreModerator", "You're a moderator here") : t("mobile.chat.youAreMember", "You're a member of this room.")}
        </AppText>
        <Button
          title={t("mobile.chat.leaveRoom", "Leave room")}
          icon="logout"
          variant="danger"
          loading={leave.isPending}
          loadingTitle={t("mobile.chat.leaving", "Leaving…")}
          onPress={() => void onLeave()}
        />
      </View>
    ) : undefined;

  return (
    <PageList<Row>
      area="chat"
      title={t("mobile.chat.roomMembersTitle", "Room members")}
      subtitle={r ? roomTitle(r) : undefined}
      intro={intro}
      ListFooterComponent={footer}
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
          <View>
            <InboxRow
              avatarName={item.q.userName}
              avatarUri={item.q.userAvatar}
              title={item.q.userName}
              subtitle={t("mobile.chat.wantsToJoin", "Wants to join")}
              accessibilityLabel={t("mobile.chat.wantsToJoinA11y", "{name} wants to join", { name: item.q.userName })}
              right={
                <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: spacing.xs }}>
                  <Button
                    title={t("mobile.chat.approve", "Approve")}
                    size="sm"
                    variant="aurora"
                    disabled={decide.isPending}
                    accessibilityLabel={t("mobile.chat.approveRequestA11y", "Approve {name}'s request to join", { name: item.q.userName })}
                    onPress={() => decide.mutate({ userId: item.q.userId, action: "approve" })}
                  />
                  <Button
                    title={t("mobile.chat.decline", "Decline")}
                    size="sm"
                    variant="secondary"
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
              }
            />
            {item.last ? null : <RowDivider />}
          </View>
        ) : item.kind === "heading" ? (
          <View style={{ paddingTop: spacing.sm, paddingBottom: spacing.xxs }}>
            <GroupHeading label={item.label} count={item.count} />
          </View>
        ) : (
          <View>
            <InboxRow
              avatarName={item.m.userName}
              avatarUri={item.m.userAvatar}
              title={item.m.userId === me?.id ? t("mobile.chat.nameYou", "{name} (you)", { name: item.m.userName }) : item.m.userName}
              subtitle={item.m.role === "MODERATOR" ? t("mobile.chat.moderatorLine", "Moderator · Keeps the room safe") : t("mobile.chat.memberLine", "Member")}
              onPress={() => router.push({ pathname: "/u/[id]", params: { id: item.m.userId } })}
              accessibilityLabel={
                item.m.role === "MODERATOR"
                  ? item.m.userId === me?.id
                    ? t("mobile.chat.memberA11yModYou", "{name}, moderator, you. Open profile", { name: item.m.userName })
                    : t("mobile.chat.memberA11yMod", "{name}, moderator. Open profile", { name: item.m.userName })
                  : item.m.userId === me?.id
                    ? t("mobile.chat.memberA11yYou", "{name}, you. Open profile", { name: item.m.userName })
                    : t("mobile.chat.memberA11y", "{name}. Open profile", { name: item.m.userName })
              }
            />
            {item.last ? null : <RowDivider />}
          </View>
        )
      }
      ListEmptyComponent={
        room.isPending || (r?.canRead && members.isPending) ? (
          <View style={{ gap: spacing.sm }}>
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </View>
        ) : room.isError ? (
          <ErrorView error={room.error} onRetry={() => void room.refetch()} />
        ) : locked ? (
          r?.banned ? (
            <EmptyState emoji="🔒" title={t("mobile.chat.membersPrivate", "Members are private")} message={t("mobile.chat.cantJoin", "You can't join this room.")} />
          ) : r?.requestPending ? (
            <EmptyState
              emoji="⏳"
              title={t("mobile.chat.requestPendingTitle", "Request sent — pending")}
              message={t("mobile.chat.requestPendingMembers", "A moderator will review your request. You'll see who's here once you're in.")}
            />
          ) : r?.joinNeedsVerification ? (
            <EmptyState
              emoji="🛡️"
              title={t("mobile.cavalry.roomVerifiedOnlyTitle", "For verified members only")}
              message={t("mobile.cavalry.roomNeedsVerification", "This room is for verified first responders and rescue organisations. Get verified to join.")}
              actionLabel={t("mobile.cavalry.getVerified", "Get verified")}
              onAction={openVerification}
            />
          ) : (
            <EmptyState
              emoji="🔒"
              title={t("mobile.chat.joinToSee", "Join to see who's here")}
              message={t("mobile.chat.joinToSeeHint", "Only members can see the roster of this room.")}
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
            actionLabel={t("mobile.chat.backToRoom", "Back to the room")}
            onAction={() => router.back()}
          />
        )
      }
    />
  );
}
