import { useEffect, useState } from "react";
import { BackHandler, Pressable, View } from "react-native";
import { msg, useT, type Msg } from "@/lib/i18n";
import { alpha, reactionColors, useTheme } from "@/theme";
import { AppText, Emoji, Icon, type IconName } from "@/ui";
import type { Content as C } from "@/types/api-types";

/** Same order, emoji and words as the website picker (src/lib/reactions.ts). Translate `label` with `t.msg()`. */
export const REACTIONS: readonly { type: C.ContentReactionType; emoji: string; label: Msg }[] = [
  { type: "LIKE", emoji: "👍", label: msg("mobile.content.reactionLike", "Like") },
  { type: "HEART", emoji: "❤️", label: msg("mobile.content.reactionLove", "Love") },
  { type: "CARE", emoji: "🤗", label: msg("mobile.content.reactionCare", "Sending love") },
  { type: "STRENGTH", emoji: "💪", label: msg("mobile.content.reactionStrength", "You've got this") },
  { type: "PROUD", emoji: "🌟", label: msg("mobile.content.reactionProud", "Proud of you") },
  { type: "SAME", emoji: "🙋", label: msg("mobile.content.reactionSame", "Same here") },
];

export const reactionOf = (type: C.ContentReactionType | null) => REACTIONS.find((r) => r.type === type) ?? null;

export interface ReactionButtonProps {
  reaction: C.ContentReactionType | null;
  count: number;
  onReact: (type: C.ContentReactionType) => void;
  color: string;
  /** Smaller pill for comments. */
  compact?: boolean;
}

/**
 * Tap = Like (or take your reaction back). Long-press or the chevron opens
 * the six-reaction picker. Picking your current reaction removes it.
 */
export function ReactionButton({ reaction, count, onReact, color, compact }: ReactionButtonProps) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const [open, setOpen] = useState(false);
  const mine = reactionOf(reaction);

  // Android Back closes the picker, not the page under it.
  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [open]);

  const pick = (type: C.ContentReactionType) => {
    setOpen(false);
    onReact(type);
  };

  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Pressable
          onPress={() => pick(reaction ?? "LIKE")}
          onLongPress={() => setOpen(true)}
          // The compact pill is 32pt tall; the slop brings the touch target to 44pt.
          hitSlop={compact ? 6 : undefined}
          accessibilityRole="button"
          accessibilityState={{ selected: !!reaction }}
          accessibilityLabel={
            mine
              ? t.plural(
                  "mobile.content.reactedA11y",
                  count,
                  { one: "You reacted {reaction}. {count} reaction. Tap to remove, long-press to change.", other: "You reacted {reaction}. {count} reactions. Tap to remove, long-press to change." },
                  { reaction: t.msg(mine.label) },
                )
              : t.plural("mobile.content.reactA11y", count, { one: "React. {count} reaction. Long-press for more reactions.", other: "React. {count} reactions. Long-press for more reactions." })
          }
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.xs,
            minHeight: compact ? 32 : 44,
            paddingHorizontal: compact ? spacing.sm : spacing.md,
            borderTopLeftRadius: radius.pill,
            borderBottomLeftRadius: radius.pill,
            backgroundColor: reaction ? alpha(color, "22") : colors.surfaceMuted,
            transform: [{ scale: pressed ? 0.96 : 1 }],
          })}
        >
          {mine ? <Emoji size={compact ? 14 : 17} color={reactionColors[mine.emoji]}>{mine.emoji}</Emoji> : <Icon name="thumb-up-off-alt" size={compact ? 16 : 19} color={colors.textMuted} />}
          <AppText variant={compact ? "caption" : "label"} style={{ color: reaction ? color : colors.textMuted, fontWeight: "700" }}>
            {count > 0 ? count : compact ? "" : t("mobile.content.react", "React")}
          </AppText>
        </Pressable>
        <Pressable
          onPress={() => setOpen((o) => !o)}
          accessibilityRole="button"
          accessibilityLabel={open ? t("mobile.content.closeReactions", "Close reactions") : t("mobile.content.chooseReaction", "Choose a reaction")}
          hitSlop={6}
          style={{
            minHeight: compact ? 32 : 44,
            justifyContent: "center",
            paddingHorizontal: spacing.xs + 2,
            borderTopRightRadius: radius.pill,
            borderBottomRightRadius: radius.pill,
            backgroundColor: reaction ? alpha(color, "16") : colors.surfaceMuted,
            borderLeftWidth: 1,
            borderLeftColor: colors.border,
          }}
        >
          <Icon name={open ? "expand-less" : "expand-more"} size={compact ? 16 : 18} color={colors.textMuted} />
        </Pressable>
      </View>
      {open ? (
        <View
          accessibilityRole="menu"
          style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, padding: spacing.xs, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignSelf: "flex-start" }}
        >
          {REACTIONS.map((r) => (
            <Pressable
              key={r.type}
              onPress={() => pick(r.type)}
              accessibilityRole="menuitem"
              accessibilityLabel={reaction === r.type ? t("mobile.content.removeReactionA11y", "Remove {reaction}", { reaction: t.msg(r.label) }) : t.msg(r.label)}
              style={({ pressed }) => ({
                width: 44,
                height: 44,
                borderRadius: 22,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: reaction === r.type ? alpha(color, "2A") : "transparent",
                transform: [{ scale: pressed ? 1.2 : 1 }],
              })}
            >
              <Emoji size={24} color={reactionColors[r.emoji]}>{r.emoji}</Emoji>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export interface ActionPillProps {
  icon: IconName;
  activeIcon?: IconName;
  label: string;
  active?: boolean;
  count?: number;
  onPress: () => void;
  color: string;
  disabled?: boolean;
}

/** A 44pt pill for save / comment / share style actions. */
export function ActionPill({ icon, activeIcon, label, active, count, onPress, color, disabled }: ActionPillProps) {
  const { colors, spacing, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active, disabled: !!disabled }}
      accessibilityLabel={count !== undefined ? `${label}, ${count}` : label}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xs,
        minHeight: 44,
        paddingHorizontal: spacing.md,
        borderRadius: radius.pill,
        backgroundColor: active ? alpha(color, "22") : colors.surfaceMuted,
        opacity: disabled ? 0.55 : 1,
        transform: [{ scale: pressed ? 0.96 : 1 }],
      })}
    >
      <Icon name={active && activeIcon ? activeIcon : icon} size={19} color={active ? color : colors.textMuted} />
      <AppText variant="label" style={{ color: active ? color : colors.textMuted, fontWeight: "700" }}>
        {count !== undefined ? count : label}
      </AppText>
    </Pressable>
  );
}
