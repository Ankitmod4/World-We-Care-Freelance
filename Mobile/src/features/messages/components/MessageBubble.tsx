import { memo } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { Image } from "expo-image";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Icon, RichText } from "@/ui";
import { clockTime } from "../format";

export interface BubbleContent {
  body: string;
  /** Server path ("/uploads/…") or a local file uri for a pending photo. */
  image: string | null;
  deleted: boolean;
  createdAt: string;
}

export interface MessageBubbleProps {
  content: BubbleContent;
  own: boolean;
  /** Same sender as the bubble above → tighter corner + spacing. */
  joinedAbove: boolean;
  /** Same sender as the bubble below → no time line. */
  joinedBelow: boolean;
  /** Line under the bubble ("Seen", "Sent"). */
  receipt?: string | null;
  /** Pending state for optimistic sends. */
  sending?: boolean;
  failed?: string | null;
  onRetry?: () => void;
  onDiscard?: () => void;
  onLongPress?: () => void;
  otherName: string;
}

/** One chat bubble. Own messages sit on the right in the area tint; theirs on the left on surface. */
export const MessageBubble = memo(function MessageBubble({
  content,
  own,
  joinedAbove,
  joinedBelow,
  receipt,
  sending,
  failed,
  onRetry,
  onDiscard,
  onLongPress,
  otherName,
}: MessageBubbleProps) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("messages");
  const big = radius.xl - 2;
  const small = spacing.xs + 2;
  const time = clockTime(content.createdAt, t);
  const src = content.image ? (content.image.startsWith("/") || /^https?:/i.test(content.image) ? mediaUrl(content.image) : content.image) : undefined;

  const corners = own
    ? { borderTopLeftRadius: big, borderBottomLeftRadius: big, borderTopRightRadius: joinedAbove ? small : big, borderBottomRightRadius: joinedBelow ? small : big }
    : { borderTopRightRadius: big, borderBottomRightRadius: big, borderTopLeftRadius: joinedAbove ? small : big, borderBottomLeftRadius: joinedBelow ? small : big };

  const who = own ? t("mobile.messages.you", "You") : otherName;
  const spoken = content.deleted
    ? t("mobile.messages.bubbleDeletedA11y", "{who}: message deleted, {time}", { who, time })
    : [
        t("mobile.messages.bubbleA11y", "{who}: {text}", { who, text: content.body || t("mobile.messages.photo", "Photo") }),
        content.image && content.body ? t("mobile.messages.withPhotoA11y", "with a photo") : null,
        time,
        failed ? t("mobile.messages.notSentA11y", "not sent") : sending ? t("mobile.messages.sendingA11y", "sending") : receipt || null,
      ]
        .filter(Boolean)
        .join(", ");

  return (
    <View style={{ alignItems: own ? "flex-end" : "flex-start", marginTop: joinedAbove ? 2 : spacing.sm }}>
      <Pressable
        onLongPress={onLongPress}
        delayLongPress={300}
        disabled={!onLongPress}
        accessibilityRole={onLongPress ? "button" : "text"}
        accessibilityLabel={spoken}
        accessibilityHint={onLongPress ? t("mobile.messages.longPressHint", "Long press for options") : undefined}
        accessibilityActions={onLongPress ? [{ name: "longpress", label: t("mobile.messages.optionsA11y", "Message options") }] : undefined}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === "longpress") onLongPress?.();
        }}
        style={({ pressed }) => ({
          maxWidth: "80%",
          minHeight: 44,
          justifyContent: "center",
          overflow: "hidden",
          ...corners,
          borderWidth: 1,
          borderColor: content.deleted ? colors.border : own ? alpha(a.color, "40") : colors.border,
          borderStyle: content.deleted ? "dashed" : "solid",
          backgroundColor: content.deleted ? "transparent" : own ? alpha(a.color, pressed ? "33" : "1F") : pressed ? colors.surfaceHover : colors.surface,
          opacity: sending ? 0.7 : 1,
        })}
      >
        {content.deleted ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>
            <Icon name="block" size={14} color={colors.textSubtle} />
            <AppText variant="caption" style={{ fontStyle: "italic", color: colors.textSubtle }}>
              {t("mobile.messages.deleted", "This message was deleted")}
            </AppText>
          </View>
        ) : (
          <>
            {src ? (
              <Image
                source={src}
                style={{ width: 220, height: 220, backgroundColor: colors.surfaceMuted }}
                contentFit="cover"
                transition={150}
                accessibilityIgnoresInvertColors
              />
            ) : null}
            {content.body ? (
              <View style={{ paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>
                <RichText text={content.body} />
              </View>
            ) : null}
          </>
        )}
      </Pressable>

      {failed ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, marginTop: spacing.xxs }}>
          <Icon name="error-outline" size={14} color={colors.danger} />
          <AppText variant="caption" tone="danger" numberOfLines={2} style={{ maxWidth: 200 }}>
            {failed}
          </AppText>
          {onRetry ? (
            <Pressable
              onPress={onRetry}
              accessibilityRole="button"
              accessibilityLabel={t("mobile.messages.retryA11y", "Retry sending")}
              hitSlop={spacing.sm}
              style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.xs }}
            >
              <AppText variant="caption" style={{ color: a.text, fontWeight: "700" }}>
                {t("mobile.messages.retry", "Retry")}
              </AppText>
            </Pressable>
          ) : null}
          {onDiscard ? (
            <Pressable
              onPress={onDiscard}
              accessibilityRole="button"
              accessibilityLabel={t("mobile.messages.removeUnsentA11y", "Remove unsent message")}
              hitSlop={spacing.sm}
              style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.xs }}
            >
              <AppText variant="caption" tone="muted" style={{ fontWeight: "700" }}>
                {t("mobile.messages.remove", "Remove")}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      ) : sending ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, marginTop: spacing.xxs }}>
          <ActivityIndicator size="small" color={a.color} />
          <AppText variant="caption" tone="subtle">
            {t("mobile.messages.sending", "Sending…")}
          </AppText>
        </View>
      ) : !joinedBelow || receipt ? (
        <AppText variant="caption" tone="subtle" style={{ marginTop: spacing.xxs, fontSize: 11, lineHeight: 14 }}>
          {[!joinedBelow ? time : null, receipt].filter(Boolean).join(" · ")}
        </AppText>
      ) : null}
    </View>
  );
});

/** Divided day heading between bubbles ("TODAY ─────"). */
export function DayDivider({ label }: { label: string }) {
  const { colors, spacing } = useTheme();
  const a = useArea("messages");
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.lg, marginBottom: spacing.xs }} accessibilityRole="header">
      <View style={{ flex: 1, height: 1, backgroundColor: colors.borderSoft }} />
      <AppText variant="micro" style={{ color: a.text, textTransform: "uppercase" }}>
        {label}
      </AppText>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.borderSoft }} />
    </View>
  );
}
