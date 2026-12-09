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

/** Glass pill look (idle) and gold-outline look (chosen), shared by the reaction and action pills. */
function usePillLook() {
  const { colors, scheme, gold } = useTheme();
  const dark = scheme === "dark";
  return (active: boolean) => ({
    bg: active ? alpha(colors.accent, dark ? "1F" : "26") : dark ? "rgba(255,255,255,0.05)" : colors.surface,
    border: active ? alpha(colors.accent, dark ? "88" : "AA") : dark ? "rgba(255,255,255,0.1)" : colors.border,
    fg: active ? gold : dark ? "#b9b5d6" : colors.textMuted,
  });
}

/**
 * Tap = Like (or take your reaction back). Long-press or the chevron opens
 * the six-reaction picker. Picking your current reaction removes it.
 * Drawn as the designs' pill: glass when idle, gold outline with the
 * reaction's word ("Same here 210") once you've reacted.
 */
export function ReactionButton({ reaction, count, onReact, color, compact }: ReactionButtonProps) {
  const { colors, spacing, radius, scheme, gold, motion } = useTheme();
  const t = useT();
  const look = usePillLook();
  const [open, setOpen] = useState(false);
  const mine = reactionOf(reaction);
  const l = look(!!reaction);
  void color;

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

  const height = compact ? 30 : 36;
  const textStyle = { fontSize: compact ? 12.5 : 14, lineHeight: compact ? 16 : 18, fontWeight: "500" as const, color: l.fg, fontVariant: ["tabular-nums" as const] };

  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", borderRadius: radius.pill, borderWidth: 1, borderColor: l.border, backgroundColor: l.bg, overflow: "hidden" }}>
        <Pressable
          onPress={() => pick(reaction ?? "LIKE")}
          onLongPress={() => setOpen(true)}
          // The pill is 30–36pt tall; the slop brings the touch target to 44pt.
          hitSlop={{ top: (44 - height) / 2, bottom: (44 - height) / 2 }}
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
            gap: spacing.xs + 1,
            minHeight: height - 2,
            paddingLeft: compact ? spacing.sm + 2 : spacing.md + 2,
            paddingRight: compact ? spacing.xs + 2 : spacing.sm + 2,
            opacity: pressed ? 0.7 : 1,
            transform: [{ scale: pressed ? motion.pressScale.pill : 1 }],
          })}
        >
          {mine && compact ? (
            <Emoji size={13} color={gold}>
              {mine.emoji}
            </Emoji>
          ) : !mine ? (
            <Icon name="thumb-up-off-alt" size={compact ? 15 : 17} color={l.fg} />
          ) : null}
          <AppText style={textStyle}>
            {mine && !compact ? `${t.msg(mine.label)}${count > 0 ? ` ${t.number(count)}` : ""}` : count > 0 ? t.number(count) : compact ? "" : t("mobile.content.react", "React")}
          </AppText>
        </Pressable>
        <Pressable
          onPress={() => setOpen((o) => !o)}
          accessibilityRole="button"
          accessibilityLabel={open ? t("mobile.content.closeReactions", "Close reactions") : t("mobile.content.chooseReaction", "Choose a reaction")}
          hitSlop={{ top: (44 - height) / 2, bottom: (44 - height) / 2, right: 4 }}
          style={({ pressed }) => ({ minHeight: height - 2, justifyContent: "center", paddingLeft: 2, paddingRight: compact ? spacing.xs + 2 : spacing.sm + 2, opacity: pressed ? 0.6 : 1 })}
        >
          <Icon name={open ? "expand-less" : "expand-more"} size={compact ? 14 : 16} color={l.fg} />
        </Pressable>
      </View>
      {open ? (
        <View
          accessibilityRole="menu"
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: spacing.xs,
            padding: spacing.xs,
            borderRadius: radius.card,
            backgroundColor: scheme === "dark" ? "#1d1b33" : colors.surface,
            borderWidth: 1,
            borderColor: scheme === "dark" ? "rgba(255,255,255,0.1)" : colors.border,
            alignSelf: "flex-start",
            maxWidth: "100%",
          }}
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
                borderWidth: reaction === r.type ? 1 : 0,
                borderColor: alpha(colors.accent, "99"),
                backgroundColor: reaction === r.type ? alpha(colors.accent, "1F") : "transparent",
                transform: [{ scale: pressed ? 1.2 : 1 }],
              })}
            >
              <Emoji size={22} color={reaction === r.type ? gold : reactionColors[r.emoji] ?? gold}>
                {r.emoji}
              </Emoji>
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
  /** Kept for older call sites; active pills are always gold. */
  color: string;
  disabled?: boolean;
}

/** Save / comment / share pill: glass, gold outline when on; 36pt with a 44pt touch area. */
export function ActionPill({ icon, activeIcon, label, active, count, onPress, color, disabled }: ActionPillProps) {
  const { spacing, radius, motion } = useTheme();
  const look = usePillLook();
  const l = look(!!active);
  void color;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={{ top: 4, bottom: 4 }}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active, disabled: !!disabled }}
      accessibilityLabel={count !== undefined ? `${label}, ${count}` : label}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xs + 1,
        minHeight: 36,
        paddingHorizontal: spacing.md + 2,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: l.border,
        backgroundColor: l.bg,
        opacity: disabled ? motion.disabledOpacity : 1,
        transform: [{ scale: pressed ? motion.pressScale.pill : 1 }],
      })}
    >
      <Icon name={active && activeIcon ? activeIcon : icon} size={17} color={l.fg} />
      <AppText style={{ fontSize: 14, lineHeight: 18, fontWeight: "500", color: l.fg, fontVariant: ["tabular-nums"] }}>{count !== undefined ? count : label}</AppText>
    </Pressable>
  );
}
