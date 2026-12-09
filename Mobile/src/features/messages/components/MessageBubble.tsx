import { Fragment, memo, type ReactNode } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { useTheme } from "@/theme";
import { AppText, Icon } from "@/ui";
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

/** Received bubbles are glass; sent ones carry the Aurora gradient. */
export function useBubbleLook() {
  const { colors, scheme } = useTheme();
  const dark = scheme === "dark";
  return {
    received: dark
      ? { backgroundColor: "rgba(255,255,255,0.055)", borderWidth: 1, borderColor: "rgba(255,255,255,0.1)" }
      : { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, boxShadow: "0 4px 14px -10px rgba(59,42,122,0.25)" },
    receivedPressed: dark ? "rgba(255,255,255,0.09)" : colors.surfaceHover,
  };
}

const RULES: { re: RegExp; style: object }[] = [
  { re: /\*\*([^*]+)\*\*|__([^_]+)__/, style: { fontWeight: "700" } },
  { re: /~~([^~]+)~~/, style: { textDecorationLine: "line-through", opacity: 0.8 } },
  { re: /\*([^*\n]+)\*|_([^_\n]+)_/, style: { fontStyle: "italic" } },
];

/** **bold**, *italic*, ~~strike~~ and line breaks, in one colour (white on Aurora). */
function inline(text: string, key: string, color: string): ReactNode[] {
  const out: ReactNode[] = [];
  let rest = text;
  let i = 0;
  let guard = 0;
  while (rest.length && guard++ < 2000) {
    let best: { start: number; m: RegExpExecArray; style: object } | null = null;
    for (const r of RULES) {
      const m = r.re.exec(rest);
      if (m && (best === null || m.index < best.start)) best = { start: m.index, m, style: r.style };
    }
    if (!best) {
      out.push(rest);
      break;
    }
    if (best.start > 0) out.push(rest.slice(0, best.start));
    const k = `${key}-${i++}`;
    out.push(
      <AppText key={k} style={[best.style, { color }]}>
        {inline(best.m[1] ?? best.m[2] ?? "", k, color)}
      </AppText>,
    );
    rest = rest.slice(best.start + best.m[0].length);
  }
  return out;
}

export function BubbleText({ text, color }: { text: string; color: string }) {
  return (
    <AppText style={{ color, fontSize: 14.5, lineHeight: 20 }}>
      {text.split("\n").map((line, n, all) => (
        <Fragment key={n}>
          {inline(line, `l${n}`, color)}
          {n < all.length - 1 ? "\n" : null}
        </Fragment>
      ))}
    </AppText>
  );
}

/** One chat bubble. Own messages sit on the right in Aurora; theirs on the left in glass. */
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
  const { colors, spacing, gradients, gold } = useTheme();
  const look = useBubbleLook();
  const t = useT();
  const big = 20;
  const small = 6;
  const time = clockTime(content.createdAt, t);
  const src = content.image ? (content.image.startsWith("/") || /^https?:/i.test(content.image) ? mediaUrl(content.image) : content.image) : undefined;

  // The corner nearest the sender is tucked in, like the designs.
  const corners = own
    ? { borderTopLeftRadius: big, borderBottomLeftRadius: big, borderTopRightRadius: joinedAbove ? small : big, borderBottomRightRadius: small }
    : { borderTopRightRadius: big, borderBottomRightRadius: big, borderTopLeftRadius: joinedAbove ? small : big, borderBottomLeftRadius: small };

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

  const solid = own && !content.deleted;

  return (
    <View style={{ alignItems: own ? "flex-end" : "flex-start", marginTop: joinedAbove ? 4 : spacing.md }}>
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
          ...(content.deleted
            ? { borderWidth: 1, borderColor: colors.border, borderStyle: "dashed" as const, backgroundColor: "transparent" }
            : solid
              ? { backgroundColor: gradients.aurora[0] }
              : { ...look.received, backgroundColor: pressed ? look.receivedPressed : look.received.backgroundColor }),
          opacity: sending ? 0.7 : pressed && solid ? 0.9 : 1,
        })}
      >
        {solid ? (
          <LinearGradient colors={[gradients.aurora[0], gradients.aurora[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
        ) : null}
        {content.deleted ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }}>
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
                style={{ width: 220, maxWidth: "100%", aspectRatio: 1, backgroundColor: colors.surfaceMuted }}
                contentFit="cover"
                transition={150}
                accessibilityIgnoresInvertColors
              />
            ) : null}
            {content.body ? (
              <View style={{ paddingHorizontal: 14, paddingVertical: 10 }}>
                <BubbleText text={content.body} color={own ? "#ffffff" : colors.text} />
              </View>
            ) : null}
          </>
        )}
      </Pressable>

      {failed ? (
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end", gap: spacing.xs, marginTop: spacing.xxs }}>
          <Icon name="error-outline" size={14} color={colors.danger} />
          <AppText variant="caption" tone="danger" style={{ flexShrink: 1 }}>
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
              <AppText variant="caption" style={{ color: gold, fontWeight: "700" }}>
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
          <ActivityIndicator size="small" color={colors.textMuted} />
          <AppText variant="caption" tone="subtle">
            {t("mobile.messages.sending", "Sending…")}
          </AppText>
        </View>
      ) : !joinedBelow || receipt ? (
        <AppText tone="subtle" style={{ marginTop: 4, marginHorizontal: 4, fontSize: 11, lineHeight: 14 }}>
          {[!joinedBelow ? time : null, receipt].filter(Boolean).join(" · ")}
        </AppText>
      ) : null}
    </View>
  );
});

/** Centred muted day line between bubbles ("Today"). */
export function DayDivider({ label }: { label: string }) {
  const { spacing } = useTheme();
  return (
    <View style={{ alignItems: "center", marginTop: spacing.md, marginBottom: spacing.xxs }} accessibilityRole="header">
      <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
        {label}
      </AppText>
    </View>
  );
}
