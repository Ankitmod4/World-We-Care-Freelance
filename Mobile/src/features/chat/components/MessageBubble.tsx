/**
 * One message in the timeline. Own messages sit on the right; the name and
 * avatar show once at the top of a turn and the time once at its end.
 * Anonymous messages never show the real author (spec privacy note).
 */
import { Fragment, memo } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { PostImageGrid } from "@/features/feed/components/PostImages";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Avatar, Icon } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";
import { clockTime, displayName } from "../format";
import type { TimelineMessage } from "../hooks";

export interface MessageBubbleProps {
  m: TimelineMessage;
  first: boolean;
  last: boolean;
  /** Support / crisis rooms: quieter own bubbles. */
  calm: boolean;
  canReact: boolean;
  onLongPress: (m: TimelineMessage) => void;
  onReact: (id: string, emoji: M.ChatReactionEmoji) => void;
  onRetry: (localId: string) => void;
  onDiscard: (localId: string) => void;
}

const AVATAR = 32;

/** Bold @mentions inside the body. */
function Body({ text, color, mentionColor }: { text: string; color: string; mentionColor: string }) {
  const parts = text.split(/(@[^\s@]+(?: [A-Z][^\s@]*)?)/g);
  return (
    <AppText selectable style={{ color }}>
      {parts.map((p, i) =>
        p.startsWith("@") ? (
          <AppText key={i} style={{ color: mentionColor, fontWeight: "700" }}>
            {p}
          </AppText>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </AppText>
  );
}

function isReaction(e: string): e is M.ChatReactionEmoji {
  return e === "❤️" || e === "🙏" || e === "🫂" || e === "👍" || e === "🎉" || e === "😢";
}

export const MessageBubble = memo(function MessageBubble({ m, first, last, calm, canReact, onLongPress, onReact, onRetry, onDiscard }: MessageBubbleProps) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("chat");
  const { width } = useWindowDimensions();
  const own = m.isOwn;
  const name = displayName(m);
  const maxW = Math.min(width * 0.78, 520);
  const sending = m.local?.status === "sending";
  const failed = m.local?.status === "failed";
  const profileId = !m.isAnonymous && !own && m.authorId ? m.authorId : null;

  const solid = own && !calm;
  const bg = own ? (solid ? a.strong : alpha(a.color, "1F")) : colors.surface;
  const fg = solid ? colors.onHero : colors.text;
  const border = own ? (solid ? a.strong : alpha(a.color, "40")) : colors.border;
  const mention = solid ? colors.onHero : a.text;

  const r = radius.xl - 2;
  const corners = own
    ? { borderTopRightRadius: first ? r : radius.sm, borderBottomRightRadius: last ? r : radius.sm }
    : { borderTopLeftRadius: first ? r : radius.sm, borderBottomLeftRadius: last ? r : radius.sm };

  const openProfile = () => profileId && router.push({ pathname: "/u/[id]", params: { id: profileId } });

  const spoken = [own ? "You" : name, m.body || (m.attachments.length ? `${m.attachments.length} photo${m.attachments.length > 1 ? "s" : ""}` : ""), clockTime(m.createdAt), m.edited ? "edited" : null, m.isPinned ? "pinned" : null, sending ? "sending" : null, failed ? "not sent" : null]
    .filter(Boolean)
    .join(", ");

  return (
    <View style={{ flexDirection: own ? "row-reverse" : "row", gap: spacing.sm, marginTop: first ? spacing.md : spacing.xxs }}>
      {!own ? (
        <View style={{ width: AVATAR }}>
          {first ? (
            profileId ? (
              <Pressable onPress={openProfile} accessibilityRole="button" accessibilityLabel={`Open ${name}'s profile`} hitSlop={6}>
                <Avatar uri={m.authorAvatar} name={name} size={AVATAR} color={a.strong} />
              </Pressable>
            ) : (
              <Avatar anonymous={m.isAnonymous} uri={m.isAnonymous ? null : m.authorAvatar} name={name} size={AVATAR} color={a.strong} />
            )
          ) : null}
        </View>
      ) : null}

      <View style={{ maxWidth: maxW, alignItems: own ? "flex-end" : "flex-start", gap: spacing.xxs, flexShrink: 1 }}>
        {first && !own ? (
          <AppText variant="caption" style={{ fontWeight: "700", color: m.isAnonymous ? colors.textMuted : a.text, marginLeft: spacing.xs }}>
            {name}
          </AppText>
        ) : null}

        <Pressable
          onLongPress={() => onLongPress(m)}
          delayLongPress={300}
          accessibilityRole="button"
          accessibilityLabel={spoken}
          accessibilityHint="Double tap and hold for options"
          accessibilityActions={[{ name: "longpress", label: "Message options" }]}
          onAccessibilityAction={(e) => e.nativeEvent.actionName === "longpress" && onLongPress(m)}
          style={({ pressed }) => ({
            backgroundColor: bg,
            borderWidth: 1,
            borderColor: failed ? colors.danger : border,
            borderRadius: r,
            ...corners,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
            gap: spacing.sm,
            opacity: sending ? 0.7 : 1,
            transform: [{ scale: pressed ? 0.985 : 1 }],
          })}
        >
          {m.replyTo ? (
            <View
              style={{
                borderLeftWidth: 3,
                borderLeftColor: solid ? colors.onHeroMuted : a.color,
                paddingLeft: spacing.sm,
                paddingVertical: spacing.xxs,
                backgroundColor: solid ? colors.onHeroSoft : alpha(a.color, "12"),
                borderRadius: radius.sm,
              }}
            >
              <AppText variant="caption" style={{ fontWeight: "700", color: solid ? colors.onHero : a.text }} numberOfLines={1}>
                ↩ {m.replyTo.authorName}
              </AppText>
              <AppText variant="caption" numberOfLines={2} style={{ color: solid ? colors.onHeroMuted : colors.textMuted }}>
                {m.replyTo.body || "📷 Photo"}
              </AppText>
            </View>
          ) : null}
          {m.attachments.length ? (
            <View style={{ width: Math.min(maxW - spacing.xl, 260) }}>
              <PostImageGrid images={m.attachments} />
            </View>
          ) : null}
          {m.body ? <Body text={m.body} color={fg} mentionColor={mention} /> : null}
        </Pressable>

        {m.reactions.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, justifyContent: own ? "flex-end" : "flex-start" }}>
            {m.reactions.map((re) => {
              const enabled = canReact && !m.local && isReaction(re.emoji);
              return (
                <Pressable
                  key={re.emoji}
                  disabled={!enabled}
                  onPress={() => isReaction(re.emoji) && onReact(m.id, re.emoji)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: re.mine, disabled: !enabled }}
                  accessibilityLabel={`${re.emoji} ${re.count}${re.mine ? ", you reacted. Tap to remove" : ". Tap to react"}`}
                  hitSlop={{ top: 8, bottom: 8, left: 2, right: 2 }}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing.xxs,
                    minHeight: 28,
                    paddingHorizontal: spacing.sm,
                    borderRadius: radius.pill,
                    borderWidth: 1,
                    borderColor: re.mine ? a.color : colors.border,
                    backgroundColor: re.mine ? alpha(a.color, "1F") : colors.surface,
                    transform: [{ scale: pressed ? 0.94 : 1 }],
                  })}
                >
                  <AppText style={{ fontSize: 14, lineHeight: 18 }}>{re.emoji}</AppText>
                  <AppText variant="caption" style={{ fontWeight: "700", color: re.mine ? a.text : colors.textMuted, fontVariant: ["tabular-nums"] }}>
                    {re.count}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {failed && m.local ? (
          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end", gap: spacing.xs }}>
            <Icon name="error-outline" size={14} color={colors.danger} />
            <AppText variant="caption" style={{ color: colors.danger, flexShrink: 1 }} accessibilityLiveRegion="polite">
              {m.local.error ?? "Not sent."}
            </AppText>
            <Pressable onPress={() => onRetry(m.id)} accessibilityRole="button" accessibilityLabel="Retry sending" style={{ minHeight: 44, minWidth: 44, justifyContent: "center", paddingHorizontal: spacing.sm }}>
              <AppText variant="caption" style={{ fontWeight: "700", color: a.text }}>
                Retry
              </AppText>
            </Pressable>
            <Pressable onPress={() => onDiscard(m.id)} accessibilityRole="button" accessibilityLabel="Discard this message" style={{ minHeight: 44, minWidth: 44, justifyContent: "center", paddingHorizontal: spacing.sm }}>
              <AppText variant="caption" tone="muted" style={{ fontWeight: "700" }}>
                Discard
              </AppText>
            </Pressable>
          </View>
        ) : last || sending || m.edited || m.isPinned || m.pending ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.xs }}>
            {m.isPinned ? <Icon name="push-pin" size={12} color={a.text} /> : null}
            {own && m.isAnonymous ? (
              <AppText variant="micro" tone="muted" style={{ letterSpacing: 0 }}>
                🕶️ anonymous ·
              </AppText>
            ) : null}
            <AppText variant="micro" tone="subtle" style={{ letterSpacing: 0, fontWeight: "600" }}>
              {[sending ? "Sending…" : last ? clockTime(m.createdAt) : null, m.edited ? "edited" : null, m.isPinned ? "pinned" : null].filter(Boolean).join(" · ")}
            </AppText>
            {m.pending ? (
              <AppText variant="micro" style={{ letterSpacing: 0, color: colors.warning }}>
                · awaiting approval
              </AppText>
            ) : null}
            {sending ? <Icon name="schedule" size={12} color={colors.textSubtle} /> : null}
          </View>
        ) : null}
      </View>
    </View>
  );
});
