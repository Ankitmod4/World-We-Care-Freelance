import { memo, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { useTheme } from "@/theme";
import { AppText, Avatar, Icon } from "@/ui";
import type { MessagingLive as ML } from "@/types/api-types";

/** Thin line between inbox rows (the designs' divided list). */
export function useHairline(): string {
  const { colors, scheme } = useTheme();
  return scheme === "dark" ? "rgba(255,255,255,0.08)" : colors.border;
}

/** Divider placed between list rows. */
export function RowDivider() {
  const line = useHairline();
  return <View style={{ height: 1, backgroundColor: line }} />;
}

/** Small gold count bubble ("3", "99+"). Nothing at 0. */
export function UnreadCount({ count, label }: { count: number; label?: string }) {
  const { colors, scheme } = useTheme();
  if (count <= 0) return null;
  return (
    <View
      accessibilityLabel={label}
      style={{
        minWidth: 20,
        height: 20,
        paddingHorizontal: 6,
        borderRadius: 10,
        backgroundColor: scheme === "dark" ? colors.accent : "#B1802C",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <AppText style={{ fontSize: 11, lineHeight: 14, fontWeight: "700", color: scheme === "dark" ? colors.onAccent : "#ffffff", fontVariant: ["tabular-nums"] }}>
        {count > 99 ? "99+" : count}
      </AppText>
    </View>
  );
}

export interface InboxRowProps {
  avatarName: string;
  avatarUri?: string | null;
  title: string;
  subtitle: string;
  /** Subtitle in mint (typing…). */
  subtitleLive?: boolean;
  /** Small dot before the subtitle (rooms: "● 3 new · 12 members"). */
  dot?: string;
  /** Clip the subtitle (message previews, like the designs); wraps when unset. */
  subtitleLines?: number;
  /** Bold title + brighter subtitle. */
  unread?: boolean;
  /** Tiny text top-right ("5m"). */
  meta?: string;
  /** Pill after the title ("Request"). */
  pill?: ReactNode;
  /** Under the meta (unread count). Part of the tappable area. */
  badge?: ReactNode;
  /** Right side action (Join / Select / unread count), outside the tappable area. */
  right?: ReactNode;
  onPress?: () => void;
  /** Long-press on the tappable area (conversation options). */
  onLongPress?: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
}

/**
 * One row of the designs' divided lists (inbox, rooms, members, people):
 * 42px gradient avatar, bold name, one muted line, optional right-hand action.
 */
export function InboxRow({ avatarName, avatarUri, title, subtitle, subtitleLive, subtitleLines, dot, unread, meta, badge, pill, right, onPress, onLongPress, accessibilityLabel, accessibilityHint }: InboxRowProps) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const main = (
    <>
      <Avatar uri={avatarUri} name={avatarName} size={42} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: spacing.sm, rowGap: 2 }}>
          <AppText style={{ flexShrink: 1, fontSize: 15.5, lineHeight: 21, fontWeight: unread ? "800" : "700", color: colors.text }}>{title}</AppText>
          {pill}
        </View>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
          {dot ? <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 5, backgroundColor: dot }} /> : null}
          <AppText
            numberOfLines={subtitleLines}
            style={{ flex: 1, fontSize: 13.5, lineHeight: 18, color: subtitleLive ? colors.success : unread ? colors.text : colors.textMuted, fontWeight: unread ? "600" : "400" }}
          >
            {subtitle}
          </AppText>
        </View>
      </View>
      {meta || badge ? (
        <View style={{ alignItems: "flex-end", gap: spacing.xs }}>
          {meta ? (
            <AppText style={{ fontSize: 11.5, lineHeight: 15, color: unread ? colors.text : colors.textSubtle, fontWeight: unread ? "700" : "400" }}>{meta}</AppText>
          ) : null}
          {badge}
        </View>
      ) : null}
    </>
  );
  const inner = { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 66, paddingVertical: spacing.md } as const;
  // The right-hand action (Join, Select) is a sibling of the tappable area, never inside it.
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
      {onPress ? (
        <Pressable
          onPress={onPress}
          onLongPress={onLongPress}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityHint={accessibilityHint}
          accessibilityActions={onLongPress ? [{ name: "longpress", label: t("mobile.messages.chatOptionsA11y", "Options") }] : undefined}
          onAccessibilityAction={onLongPress ? (e) => e.nativeEvent.actionName === "longpress" && onLongPress() : undefined}
          style={({ pressed }) => [inner, { opacity: pressed ? 0.7 : 1 }]}
        >
          {main}
        </Pressable>
      ) : (
        <View style={inner} accessible accessibilityLabel={accessibilityLabel}>
          {main}
        </View>
      )}
      {right}
    </View>
  );
}

export interface ConversationRowProps {
  conversation: ML.DmConversationSummary;
  meId: string | undefined;
  onPress: (c: ML.DmConversationSummary) => void;
  /** Conversation options (mute, archive, delete). */
  onLongPress?: (c: ML.DmConversationSummary) => void;
  /** Replaces the last-message preview (a search match). */
  previewOverride?: string;
}

/** Inbox row: avatar, name, "You: …" preview, time, unread count, "Request" pill. */
export const ConversationRow = memo(function ConversationRow({ conversation: c, meId, onPress, onLongPress, previewOverride }: ConversationRowProps) {
  const t = useT();
  const { colors } = useTheme();
  const unread = c.unread > 0;
  const mine = !!meId && c.lastSenderId === meId;
  const preview =
    previewOverride ??
    (c.lastMessageText
      ? mine
        ? t("mobile.messages.previewYou", "You: {text}", { text: c.lastMessageText })
        : c.lastMessageText
      : t("mobile.messages.previewEmpty", "Say hello"));
  const when = timeAgo(c.lastMessageAt);

  const label = [
    c.otherName,
    c.isAccepted ? null : t("mobile.messages.requestA11y", "message request"),
    c.muted ? t("mobile.messages.mutedA11y", "muted") : null,
    unread ? t.plural("mobile.messages.unreadA11y", c.unread, { one: "{count} unread", other: "{count} unread" }) : null,
    preview,
    when,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <InboxRow
      avatarName={c.otherName}
      avatarUri={c.otherAvatar}
      title={c.otherName}
      subtitle={preview.replace(/\s+/g, " ")}
      subtitleLines={1}
      unread={unread}
      meta={when}
      badge={<UnreadCount count={c.unread} />}
      pill={c.muted ? <Icon name="volume-off" size={15} color={colors.textSubtle} /> : undefined}
      onPress={() => onPress(c)}
      onLongPress={onLongPress ? () => onLongPress(c) : undefined}
      accessibilityLabel={label}
      accessibilityHint={
        onLongPress
          ? t("mobile.messages.openConversationOptionsHint", "Opens the conversation. Long-press for options")
          : t("mobile.messages.openConversationHint", "Opens the conversation")
      }
    />
  );
});
