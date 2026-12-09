import { LinearGradient } from "expo-linear-gradient";
import { InboxRow, UnreadCount } from "@/features/messages/components/ConversationRow";
import { useT } from "@/lib/i18n";
import { readableText, statusColors, useTheme } from "@/theme";
import { Button, Emoji, StatusPill } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";
import { useJoinRoom } from "../hooks";
import { memberCount, useTierStyles } from "../format";

/** Small count bubble for unread messages ("3", "99+"). Renders nothing at 0. `label` overrides the whole a11y label. */
export function RoomUnreadBadge({ count, label }: { count: number; label?: string }) {
  const t = useT();
  return <UnreadCount count={count} label={label ?? t.plural("mobile.chat.unreadCount", count, { one: "{count} unread", other: "{count} unread" })} />;
}

/** The room's icon on a soft gold-on-violet tile (locked room page). */
export function RoomEmoji({ emoji, color, size = 48 }: { emoji: string | null; color: string; size?: number }) {
  const { scheme, gold } = useTheme();
  void color;
  return (
    <LinearGradient
      colors={scheme === "dark" ? ["#2a2350", "#1d1838"] : ["#ece6fd", "#f4f0ff"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ width: size, height: size, borderRadius: size * 0.3, alignItems: "center", justifyContent: "center" }}
    >
      <Emoji size={size * 0.5} color={readableText(gold, scheme)}>
        {emoji ?? "💬"}
      </Emoji>
    </LinearGradient>
  );
}

/** "Join" / "Request" button on a room you're not in. */
function JoinButton({ room }: { room: M.ChatRoomSummary }) {
  const t = useT();
  const join = useJoinRoom(room.slug);
  const approval = room.tier === "CRISIS" || room.tier === "CAVALRY";
  return (
    <Button
      title={approval ? t("mobile.chat.request", "Request") : t("mobile.chat.join", "Join")}
      variant="secondary"
      size="sm"
      loading={join.isPending}
      accessibilityLabel={
        approval ? t("mobile.chat.requestToJoinA11y", "Request to join {name}", { name: room.name }) : t("mobile.chat.joinA11y", "Join {name}", { name: room.name })
      }
      onPress={() => join.mutate()}
    />
  );
}

/** Room row from the designs: initials disc, name, "● 3 new · 12 members" or the room's blurb, Join on the right. */
export function RoomCard({ room, onPress, showJoin = true, showDot = true }: { room: M.ChatRoomSummary; onPress: () => void; showJoin?: boolean; showDot?: boolean }) {
  const { colors } = useTheme();
  const t = useT();
  const tiers = useTierStyles();
  const tier = tiers[room.tier];
  const banned = room.membership === "BANNED";
  const requested = room.membership === "PENDING";
  const members = memberCount(t, room.memberCount);
  const unread = room.isMember ? room.unread : 0;
  const label = [
    room.name,
    tier.label,
    members,
    room.isMember ? t("mobile.chat.joinedA11y", "joined") : null,
    requested ? t("mobile.chat.requestPendingA11y", "join request pending") : null,
    unread ? t.plural("mobile.chat.unreadCount", unread, { one: "{count} unread", other: "{count} unread" }) : null,
    room.description,
  ]
    .filter(Boolean)
    .join(", ");

  const blurb = room.description || room.categoryName || members;
  const subtitle = room.isMember
    ? unread
      ? t("mobile.chat.newAndMembers", "{count} new · {members}", { count: t.number(unread), members })
      : members
    : room.tier !== "PUBLIC"
      ? `${tier.label} · ${blurb}`
      : blurb;

  return (
    <InboxRow
      avatarName={room.name}
      title={room.name}
      subtitle={subtitle}
      dot={room.isMember && showDot ? (unread ? colors.success : colors.textMuted) : undefined}
      subtitleLines={room.isMember ? undefined : 2}
      unread={unread > 0}
      badge={room.isMember ? <RoomUnreadBadge count={unread} /> : undefined}
      pill={
        requested ? (
          <StatusPill label={t("mobile.chat.requestSentPill", "Request sent")} color={statusColors.warning} />
        ) : banned ? (
          <StatusPill label={t("mobile.chat.cantPostPill", "Can't post")} color={statusColors.danger} />
        ) : null
      }
      right={!room.isMember && showJoin && !banned && !requested ? <JoinButton room={room} /> : null}
      onPress={onPress}
      accessibilityLabel={label}
    />
  );
}
