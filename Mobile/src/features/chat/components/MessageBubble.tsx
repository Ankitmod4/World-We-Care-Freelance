/**
 * One message in the timeline. Own messages sit on the right; the name and
 * avatar show once at the top of a turn and the time once at its end.
 * Anonymous messages never show the real author (spec privacy note).
 */
import { Fragment, memo } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useBubbleLook } from "@/features/messages/components/MessageBubble";
import { PostImageGrid } from "@/features/feed/components/PostImages";
import { useT } from "@/lib/i18n";
import { alpha, reactionColors, useTheme } from "@/theme";
import { AppText, Avatar, Emoji, Icon } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";
import { clockTime, displayName } from "../format";
import { RefCard } from "./RefCard";
import type { TimelineMessage } from "../hooks";

export interface MessageBubbleProps {
  m: TimelineMessage;
  first: boolean;
  last: boolean;
  /** Support / crisis rooms (kept for callers; every own bubble is Aurora now). */
  calm: boolean;
  canReact: boolean;
  onLongPress: (m: TimelineMessage) => void;
  onReact: (id: string, emoji: M.ChatReactionEmoji) => void;
  onRetry: (localId: string) => void;
  onDiscard: (localId: string) => void;
  /** The body in the reader's language, when they asked for it; `label` says so under the text. */
  translation?: { text: string; label: string } | null;
}

const AVATAR = 32;
const TEXT = { fontSize: 14.5, lineHeight: 20 } as const;

/** Bold @mentions inside the body. */
function Body({ text, color, mentionColor }: { text: string; color: string; mentionColor: string }) {
  const parts = text.split(/(@[^\s@]+(?: [A-Z][^\s@]*)?)/g);
  return (
    <AppText selectable style={[TEXT, { color }]}>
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

/** A pasted link that became a card below the bubble doesn't need saying twice. */
function withoutRefLinks(body: string, refs: M.ChatRef[] | undefined): string {
  if (!body || !refs?.length) return body;
  let out = body;
  for (const r of refs) {
    const path = `/${r.kind === "petition" ? "petitions" : "campaigns"}/${r.slug}`;
    const esc = path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`(?:https?:\\/\\/[^\\s/]+)?${esc}(?=$|[\\s?#/.,!)])[^\\s]*`, "gi"), "");
  }
  return out.replace(/[ \t]+\n/g, "\n").replace(/[ \t]{2,}/g, " ").trim();
}

export const MessageBubble = memo(function MessageBubble({ m, first, last, calm, canReact, onLongPress, onReact, onRetry, onDiscard, translation }: MessageBubbleProps) {
  const { colors, spacing, radius, gradients, gold } = useTheme();
  const look = useBubbleLook();
  const t = useT();
  const { width } = useWindowDimensions();
  void calm;
  const own = m.isOwn;
  const name = displayName(m);
  const maxW = Math.min(width * 0.78, 520);
  const sending = m.local?.status === "sending";
  const failed = m.local?.status === "failed";
  const profileId = !m.isAnonymous && !own && m.authorId ? m.authorId : null;
  const body = withoutRefLinks(m.body, m.refs);
  // Only shared cards: no empty bubble above them.
  const cardsOnly = !body && !m.attachments.length && !m.replyTo && !!m.refs?.length;

  // Sent: Aurora gradient, white text. Received: glass, with the author's name inside.
  const solid = own;
  const fg = solid ? "#ffffff" : colors.text;
  const mention = solid ? "#ffffff" : gold;

  const r = 20;
  const tuck = 6;
  const corners = own
    ? { borderTopRightRadius: first ? r : tuck, borderBottomRightRadius: tuck }
    : { borderTopLeftRadius: first ? r : tuck, borderBottomLeftRadius: tuck };

  const openProfile = () => profileId && router.push({ pathname: "/u/[id]", params: { id: profileId } });

  const spoken = [
    own ? t("mobile.chat.you", "You") : name,
    m.body || (m.attachments.length ? t.plural("mobile.chat.photoCount", m.attachments.length, { one: "{count} photo", other: "{count} photos" }) : ""),
    m.refs?.length ? t.plural("mobile.chat.sharedCount", m.refs.length, { one: "shared {count} item, below", other: "shared {count} items, below" }) : null,
    clockTime(m.createdAt, t),
    m.edited ? t("mobile.chat.edited", "edited") : null,
    m.isPinned ? t("mobile.chat.pinned", "pinned") : null,
    sending ? t("mobile.chat.sendingA11y", "sending") : null,
    failed ? t("mobile.chat.notSentA11y", "not sent") : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <View style={{ flexDirection: own ? "row-reverse" : "row", gap: spacing.md, marginTop: first ? spacing.md : 4 }}>
      {!own ? (
        <View style={{ width: AVATAR }}>
          {first ? (
            profileId ? (
              <Pressable onPress={openProfile} accessibilityRole="button" accessibilityLabel={t("mobile.chat.openProfileA11y", "Open {name}'s profile", { name })} hitSlop={6}>
                <Avatar uri={m.authorAvatar} name={name} size={AVATAR} />
              </Pressable>
            ) : (
              <Avatar anonymous={m.isAnonymous} uri={m.isAnonymous ? null : m.authorAvatar} name={name} size={AVATAR} />
            )
          ) : null}
        </View>
      ) : null}

      <View style={{ maxWidth: maxW, alignItems: own ? "flex-end" : "flex-start", gap: spacing.xxs, flexShrink: 1 }}>
        {cardsOnly ? (
          first && !own ? (
            <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "700", color: m.isAnonymous ? colors.textMuted : colors.text, paddingHorizontal: spacing.xs }}>{name}</AppText>
          ) : null
        ) : (
        <Pressable
          onLongPress={() => onLongPress(m)}
          delayLongPress={300}
          accessibilityRole="button"
          accessibilityLabel={spoken}
          accessibilityHint={t("mobile.chat.bubbleHint", "Double tap and hold for options")}
          accessibilityActions={[{ name: "longpress", label: t("mobile.chat.messageOptions", "Message options") }]}
          onAccessibilityAction={(e) => e.nativeEvent.actionName === "longpress" && onLongPress(m)}
          style={({ pressed }) => ({
            ...(solid ? { backgroundColor: gradients.aurora[0] } : { ...look.received, backgroundColor: pressed ? look.receivedPressed : look.received.backgroundColor }),
            ...(failed ? { borderWidth: 1, borderColor: colors.danger } : null),
            borderRadius: r,
            ...corners,
            overflow: "hidden",
            paddingHorizontal: 14,
            paddingVertical: 10,
            gap: spacing.xs + 2,
            opacity: sending ? 0.7 : 1,
            transform: [{ scale: pressed ? 0.985 : 1 }],
          })}
        >
          {solid ? (
            <LinearGradient colors={[gradients.aurora[0], gradients.aurora[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
          ) : null}
          {first && !own ? (
            <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "700", color: m.isAnonymous ? colors.textMuted : colors.text }}>{name}</AppText>
          ) : null}
          {m.replyTo ? (
            <View
              style={{
                borderLeftWidth: 3,
                borderLeftColor: solid ? colors.onHeroMuted : gold,
                paddingLeft: spacing.sm,
                paddingVertical: spacing.xxs,
                backgroundColor: solid ? colors.onHeroSoft : alpha(gold, "14"),
                borderRadius: radius.sm,
              }}
            >
              <AppText variant="caption" style={{ fontWeight: "700", color: solid ? colors.onHero : gold }}>
                ↩ {m.replyTo.authorName}
              </AppText>
              <AppText variant="caption" numberOfLines={2} style={{ color: solid ? colors.onHeroMuted : colors.textMuted }}>
                {m.replyTo.body || t("mobile.chat.photoPreview", "Photo")}
              </AppText>
            </View>
          ) : null}
          {m.attachments.length ? (
            <View style={{ width: Math.min(maxW - spacing.xl, 260) }}>
              <PostImageGrid images={m.attachments} />
            </View>
          ) : null}
          {body ? <Body text={translation?.text ?? body} color={fg} mentionColor={mention} /> : null}
          {m.body && translation ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xxs }}>
              <Icon name="translate" size={12} color={fg} />
              <AppText variant="micro" style={{ color: fg, opacity: 0.75 }}>
                {translation.label}
              </AppText>
            </View>
          ) : null}
        </Pressable>
        )}

        {m.refs?.length ? (
          <View style={{ gap: spacing.xs, alignItems: own ? "flex-end" : "flex-start" }}>
            {m.refs.map((r) => (
              <RefCard key={`${r.kind}:${r.id}`} r={r} width={Math.min(maxW, 300)} onLongPress={() => onLongPress(m)} />
            ))}
          </View>
        ) : null}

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
                  accessibilityLabel={
                    re.mine
                      ? t("mobile.chat.reactionMineA11y", "{emoji} {count}, you reacted. Tap to remove", { emoji: re.emoji, count: t.number(re.count) })
                      : t("mobile.chat.reactionA11y", "{emoji} {count}. Tap to react", { emoji: re.emoji, count: t.number(re.count) })
                  }
                  hitSlop={{ top: 8, bottom: 8, left: 2, right: 2 }}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing.xxs,
                    minHeight: 28,
                    paddingHorizontal: spacing.sm,
                    ...look.received,
                    borderRadius: radius.pill,
                    borderColor: re.mine ? gold : look.received.borderColor,
                    backgroundColor: re.mine ? alpha(gold, "1F") : look.received.backgroundColor,
                    transform: [{ scale: pressed ? 0.94 : 1 }],
                  })}
                >
                  <Emoji size={14} color={reactionColors[re.emoji]}>{re.emoji}</Emoji>
                  <AppText variant="caption" style={{ fontWeight: "700", color: re.mine ? gold : colors.textMuted, fontVariant: ["tabular-nums"] }}>
                    {t.number(re.count)}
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
              {m.local.error ?? t("mobile.chat.notSent", "Not sent.")}
            </AppText>
            <Pressable onPress={() => onRetry(m.id)} accessibilityRole="button" accessibilityLabel={t("mobile.chat.retrySending", "Retry sending")} style={{ minHeight: 44, minWidth: 44, justifyContent: "center", paddingHorizontal: spacing.sm }}>
              <AppText variant="caption" style={{ fontWeight: "700", color: gold }}>
                {t("mobile.chat.retry", "Retry")}
              </AppText>
            </Pressable>
            <Pressable onPress={() => onDiscard(m.id)} accessibilityRole="button" accessibilityLabel={t("mobile.chat.discardMessage", "Discard this message")} style={{ minHeight: 44, minWidth: 44, justifyContent: "center", paddingHorizontal: spacing.sm }}>
              <AppText variant="caption" tone="muted" style={{ fontWeight: "700" }}>
                {t("mobile.chat.discard", "Discard")}
              </AppText>
            </Pressable>
          </View>
        ) : last || sending || m.edited || m.isPinned || m.pending ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.xs }}>
            {m.isPinned ? <Icon name="push-pin" size={12} color={gold} /> : null}
            {own && m.isAnonymous ? (
              <AppText variant="micro" tone="muted" style={{ letterSpacing: 0 }}>
                {t("mobile.chat.anonymousTag", "anonymous ·")}
              </AppText>
            ) : null}
            <AppText variant="micro" tone="subtle" style={{ letterSpacing: 0, fontWeight: "600" }}>
              {[
                sending ? t("mobile.chat.sending", "Sending…") : last ? clockTime(m.createdAt, t) : null,
                m.edited ? t("mobile.chat.edited", "edited") : null,
                m.isPinned ? t("mobile.chat.pinned", "pinned") : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </AppText>
            {m.pending ? (
              <AppText variant="micro" style={{ letterSpacing: 0, color: colors.warning }}>
                {t("mobile.chat.awaitingApproval", "· awaiting approval")}
              </AppText>
            ) : null}
            {sending ? <Icon name="schedule" size={12} color={colors.textSubtle} /> : null}
          </View>
        ) : null}
      </View>
    </View>
  );
});
