/** Long-press sheet: quick reactions on top, then the actions this member may take. */
import { Modal, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/lib/i18n";
import { alpha, reactionColors, useArea, useTheme } from "@/theme";
import { AppText, Emoji, Icon, type IconName } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";
import { CHAT_REACTIONS } from "../api";

export interface MessageAction {
  key: string;
  label: string;
  hint?: string;
  icon: IconName;
  destructive?: boolean;
  /** Moderator tools are listed under their own heading. */
  moderator?: boolean;
  onPress: () => void;
}

export interface MessageActionSheetProps {
  visible: boolean;
  preview: string;
  /** null hides the reaction row. */
  reactions: M.ChatReaction[] | null;
  onReact: (emoji: M.ChatReactionEmoji) => void;
  actions: MessageAction[];
  onClose: () => void;
}

export function MessageActionSheet({ visible, preview, reactions, onReact, actions, onClose }: MessageActionSheetProps) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("chat");
  const insets = useSafeAreaInsets();

  const run = (fn: () => void) => {
    onClose();
    // iOS can't present the next modal (confirm / report) while this one is dismissing.
    if (Platform.OS === "ios") setTimeout(fn, 350);
    else fn();
  };

  const own = actions.filter((x) => !x.moderator);
  const mod = actions.filter((x) => x.moderator);

  const row = (x: MessageAction) => {
    const tint = x.destructive ? colors.danger : colors.text;
    return (
      <Pressable
        key={x.key}
        onPress={() => run(x.onPress)}
        accessibilityRole="button"
        accessibilityLabel={x.hint ? t("mobile.chat.actionWithHintA11y", "{label}. {hint}", { label: x.label, hint: x.hint }) : x.label}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.md,
          minHeight: 52,
          paddingHorizontal: spacing.md,
          borderRadius: radius.lg,
          backgroundColor: pressed ? colors.surfaceHover : "transparent",
        })}
      >
        <View style={{ width: 36, height: 36, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: x.destructive ? colors.dangerSoft : alpha(colors.textMuted, "1F") }}>
          <Icon name={x.icon} size={20} color={tint} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="label" style={{ color: tint }}>
            {x.label}
          </AppText>
          {x.hint ? (
            <AppText variant="caption" tone="muted">
              {x.hint}
            </AppText>
          ) : null}
        </View>
      </Pressable>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("mobile.chat.closeMenu", "Close menu")} />
      <View
        style={{
          maxHeight: "80%",
          backgroundColor: colors.surface,
          borderTopLeftRadius: radius.xl,
          borderTopRightRadius: radius.xl,
          paddingTop: spacing.md,
          paddingBottom: insets.bottom + spacing.lg,
          paddingHorizontal: spacing.lg,
        }}
      >
        <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, marginBottom: spacing.md }} />
        <ScrollView contentContainerStyle={{ gap: spacing.xs }}>
          <AppText variant="caption" tone="muted" numberOfLines={2} style={{ marginBottom: spacing.xs }}>
            {t("mobile.chat.quotedPreview", "“{text}”", { text: preview })}
          </AppText>
          {reactions ? (
            <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: spacing.sm }} accessibilityRole="toolbar" accessibilityLabel={t("mobile.chat.react", "React")}>
              {CHAT_REACTIONS.map((emoji) => {
                const mine = reactions.some((r) => r.emoji === emoji && r.mine);
                return (
                  <Pressable
                    key={emoji}
                    onPress={() => run(() => onReact(emoji))}
                    accessibilityRole="button"
                    accessibilityState={{ selected: mine }}
                    accessibilityLabel={mine ? t("mobile.chat.removeReactionA11y", "Remove {emoji} reaction", { emoji }) : t("mobile.chat.reactA11y", "React {emoji}", { emoji })}
                    style={({ pressed }) => ({
                      width: 48,
                      height: 48,
                      borderRadius: radius.pill,
                      alignItems: "center",
                      justifyContent: "center",
                      borderWidth: 1.5,
                      borderColor: mine ? a.color : colors.border,
                      backgroundColor: mine ? alpha(a.color, "1F") : colors.surfaceMuted,
                      transform: [{ scale: pressed ? 0.92 : 1 }],
                    })}
                  >
                    <Emoji size={24} color={reactionColors[emoji]}>{emoji}</Emoji>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {own.map(row)}
          {mod.length ? (
            <AppText variant="micro" style={{ color: a.text, textTransform: "uppercase", marginTop: spacing.sm, marginLeft: spacing.xs }}>
              {t("mobile.chat.moderatorTools", "Moderator tools")}
            </AppText>
          ) : null}
          {mod.map(row)}
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("mobile.common.cancel", "Cancel")} style={{ minHeight: 48, alignItems: "center", justifyContent: "center", marginTop: spacing.xs }}>
            <AppText variant="label" tone="muted">
              {t("mobile.common.cancel", "Cancel")}
            </AppText>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}
