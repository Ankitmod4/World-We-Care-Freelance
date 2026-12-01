import { memo } from "react";
import { Pressable, View } from "react-native";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Avatar, StatusPill } from "@/ui";
import type { MessagingLive as ML } from "@/types/api-types";

export interface ConversationRowProps {
  conversation: ML.DmConversationSummary;
  meId: string | undefined;
  onPress: (c: ML.DmConversationSummary) => void;
}

/** Inbox row: avatar (with unread dot), name, "You: …" preview, time, unread bubble, "Request" pill. */
export const ConversationRow = memo(function ConversationRow({ conversation: c, meId, onPress }: ConversationRowProps) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("messages");
  const unread = c.unread > 0;
  const mine = !!meId && c.lastSenderId === meId;
  const preview = c.lastMessageText
    ? mine
      ? t("mobile.messages.previewYou", "You: {text}", { text: c.lastMessageText })
      : c.lastMessageText
    : t("mobile.messages.previewEmpty", "Say hello 👋");
  const when = timeAgo(c.lastMessageAt);

  const label = [
    c.otherName,
    c.isAccepted ? null : t("mobile.messages.requestA11y", "message request"),
    unread ? t.plural("mobile.messages.unreadA11y", c.unread, { one: "{count} unread", other: "{count} unread" }) : null,
    preview,
    when,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <Pressable
      onPress={() => onPress(c)}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={t("mobile.messages.openConversationHint", "Opens the conversation")}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        minHeight: 72,
        paddingVertical: spacing.sm + spacing.xxs,
        paddingHorizontal: spacing.md,
        borderRadius: radius.xl - 4,
        borderWidth: 1,
        borderColor: pressed ? alpha(a.color, "AA") : unread ? alpha(a.color, "40") : colors.border,
        backgroundColor: unread ? alpha(a.color, "0D") : colors.surface,
        transform: [{ scale: pressed ? 0.985 : 1 }],
      })}
    >
      <View>
        <Avatar uri={c.otherAvatar} name={c.otherName} size={52} color={a.color} />
        {unread ? (
          <View
            style={{
              position: "absolute",
              right: 0,
              bottom: 2,
              width: 14,
              height: 14,
              borderRadius: 7,
              borderWidth: 2,
              borderColor: colors.surface,
              backgroundColor: a.second,
            }}
          />
        ) : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <AppText variant="cardTitle" numberOfLines={1} style={{ flexShrink: 1, fontWeight: unread ? "800" : "700" }}>
            {c.otherName}
          </AppText>
          {!c.isAccepted ? <StatusPill label={t("mobile.messages.requestPill", "Request")} color={statusColors.warning} /> : null}
          <View style={{ flex: 1 }} />
          <AppText variant="caption" style={{ color: unread ? a.text : colors.textSubtle, fontWeight: unread ? "700" : "400" }}>
            {when}
          </AppText>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <AppText
            variant="caption"
            numberOfLines={1}
            style={{ flex: 1, color: unread ? colors.text : colors.textMuted, fontWeight: unread ? "600" : "400" }}
          >
            {preview}
          </AppText>
          {unread ? (
            <View
              style={{
                minWidth: 22,
                height: 22,
                paddingHorizontal: 6,
                borderRadius: 11,
                backgroundColor: a.strong,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <AppText style={{ fontSize: 11, lineHeight: 14, fontWeight: "800", color: colors.onHero }}>{c.unread > 99 ? "99+" : c.unread}</AppText>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
});
