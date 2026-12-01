import { Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useT } from "@/lib/i18n";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Icon, StatusPill } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";
import { memberCount, roomColor, useTierStyles } from "../format";

/** Small count pill for unread messages ("3", "99+"). Renders nothing at 0. `label` overrides the whole a11y label. */
export function RoomUnreadBadge({ count, label }: { count: number; label?: string }) {
  const { colors, radius } = useTheme();
  const t = useT();
  const a = useArea("chat");
  if (count <= 0) return null;
  return (
    <View
      accessibilityLabel={label ?? t.plural("mobile.chat.unreadCount", count, { one: "{count} unread", other: "{count} unread" })}
      style={{ minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: radius.pill, backgroundColor: a.strong, alignItems: "center", justifyContent: "center" }}
    >
      <AppText style={{ fontSize: 12, lineHeight: 15, fontWeight: "700", color: colors.onHero, fontVariant: ["tabular-nums"] }}>
        {count > 99 ? "99+" : count}
      </AppText>
    </View>
  );
}

/** Emoji disc on the room's colour (a soft two-stop gradient). */
export function RoomEmoji({ emoji, color, size = 48 }: { emoji: string | null; color: string; size?: number }) {
  const { radius } = useTheme();
  return (
    <LinearGradient
      colors={[alpha(color, "40"), alpha(color, "1A")]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ width: size, height: size, borderRadius: radius.lg, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: alpha(color, "40") }}
    >
      <AppText style={{ fontSize: size * 0.5, lineHeight: size * 0.62 }} accessibilityElementsHidden importantForAccessibility="no">
        {emoji ?? "💬"}
      </AppText>
    </LinearGradient>
  );
}

export function RoomCard({ room, onPress }: { room: M.ChatRoomSummary; onPress: () => void }) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const tiers = useTierStyles();
  const tier = tiers[room.tier];
  const tint = roomColor(room.color, tier.color);
  const banned = room.membership === "BANNED";
  const requested = room.membership === "PENDING";
  const members = memberCount(t, room.memberCount);
  const label = [
    room.name,
    tier.label,
    members,
    room.isMember ? t("mobile.chat.joinedA11y", "joined") : null,
    requested ? t("mobile.chat.requestPendingA11y", "join request pending") : null,
    room.unread ? t.plural("mobile.chat.unreadCount", room.unread, { one: "{count} unread", other: "{count} unread" }) : null,
    room.description,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flexDirection: "row",
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: radius.xl - 2,
        borderWidth: 1,
        borderColor: pressed ? alpha(tint, "AA") : tier.calm ? alpha(tier.color, "40") : colors.border,
        backgroundColor: tier.calm ? alpha(tier.color, "0D") : colors.surface,
        transform: [{ scale: pressed ? 0.985 : 1 }],
      })}
    >
      <RoomEmoji emoji={room.emoji} color={tint} />
      <View style={{ flex: 1, gap: spacing.xs }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <AppText variant="cardTitle" numberOfLines={2} style={{ flex: 1 }}>
            {room.name}
          </AppText>
          <RoomUnreadBadge count={room.isMember ? room.unread : 0} />
        </View>
        {room.description ? (
          <AppText variant="caption" tone="muted" numberOfLines={2}>
            {room.description}
          </AppText>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.xxs }}>
          {room.tier !== "PUBLIC" ? <StatusPill label={`${tier.emoji} ${tier.label}`} color={tier.color} /> : null}
          {room.isMember ? <StatusPill label={t("mobile.chat.joinedPill", "Joined")} color={tiers.PUBLIC.color} /> : null}
          {requested ? <StatusPill label={t("mobile.chat.requestSentPill", "⏳ Request sent")} color={tier.color} /> : null}
          {banned ? <StatusPill label={t("mobile.chat.cantPostPill", "Can't post")} color={colors.danger} /> : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xxs }}>
            <Icon name="people-outline" size={14} color={colors.textMuted} />
            <AppText variant="caption" tone="muted">
              {members}
            </AppText>
          </View>
          {room.messageCount ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xxs }}>
              <Icon name="chat-bubble-outline" size={13} color={colors.textMuted} />
              <AppText variant="caption" tone="muted">
                {t.number(room.messageCount)}
              </AppText>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}
