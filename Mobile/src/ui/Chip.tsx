import { Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useT } from "@/lib/i18n";
import { alpha, hitSlopFor, useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Emoji } from "./Emoji";
import { Icon } from "./Icon";

export interface ChipProps {
  label: string;
  /** Kept for older call sites; chips no longer take an area colour. */
  color?: string;
  /** Fill used when active (must carry white text). Defaults to `color`. */
  activeColor?: string;
  /** Text colour when inactive (readable variant of `color`). Defaults to a readable shade of `color`. */
  textColor?: string;
  active?: boolean;
  emoji?: string;
  /** Shows a 7px colour dot before the label (instead of an emoji). */
  dot?: boolean;
  count?: number;
  /** Shows a ✕ inside the pill to clear the selection. */
  onClear?: () => void;
  onPress?: () => void;
  disabled?: boolean;
  /** When active, show a gold outline instead of the Aurora fill (amount tiles, appearance choice). */
  highlight?: boolean;
  /** Spoken label when it differs from the visible one. */
  accessibilityLabel?: string;
}

const HEIGHT = 34;

/**
 * Filter / choice pill from the designs: glass when idle, Aurora gradient when
 * chosen, or a gold outline for a highlighted choice (`highlight`).
 */
export function Chip({ label, color, activeColor, textColor, active = false, emoji, dot, count, onClear, onPress, disabled, highlight, accessibilityLabel }: ChipProps) {
  const { colors, spacing, radius, scheme, typography, motion, gradients, gold } = useTheme();
  const t = useT();
  void color;
  void activeColor;
  const dark = scheme === "dark";
  const gilded = !!highlight && active;
  const aurora = active && !gilded;
  const fg = aurora ? "#ffffff" : gilded ? gold : (textColor ?? (dark ? "#b9b5d6" : colors.textMuted));
  const slop = hitSlopFor(HEIGHT);
  const inner = (
    <>
      {emoji ? (
        <Emoji size={15} color={aurora ? fg : gold}>
          {emoji}
        </Emoji>
      ) : dot ? (
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: aurora ? fg : gold }} />
      ) : null}
      <AppText style={[typography.chip, { color: fg, flexShrink: 1 }]}>{label}</AppText>
      {count !== undefined ? (
        <View style={{ minWidth: 18, paddingHorizontal: 5, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: aurora ? "rgba(255,255,255,0.22)" : colors.accent }}>
          <AppText style={{ fontSize: 11, lineHeight: 14, fontWeight: "700", color: aurora ? "#ffffff" : colors.onAccent }}>{count}</AppText>
        </View>
      ) : null}
    </>
  );
  const box = {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: spacing.xs + spacing.xxs,
    paddingHorizontal: spacing.md + 2,
    paddingRight: onClear ? spacing.md + 2 + 20 : spacing.md + 2,
    minHeight: HEIGHT,
    borderRadius: radius.pill,
  };

  return (
    <View style={{ maxWidth: "100%" }}>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityState={{ selected: active, disabled: !!disabled }}
        accessibilityLabel={accessibilityLabel ?? (count !== undefined ? `${label}, ${count}` : label)}
        // Screen readers also get clearing as an action on the chip itself.
        accessibilityActions={onClear ? [{ name: "clear", label: t("mobile.ui.clearLabel", "Clear {label}", { label }) }] : undefined}
        onAccessibilityAction={onClear ? (e) => e.nativeEvent.actionName === "clear" && onClear() : undefined}
        hitSlop={{ top: slop, bottom: slop, left: spacing.xxs, right: spacing.xxs }}
        style={({ pressed }) => ({
          maxWidth: "100%",
          borderRadius: radius.pill,
          overflow: "hidden",
          borderWidth: aurora ? 0 : 1,
          borderColor: gilded ? alpha(colors.accent, dark ? "99" : "cc") : dark ? "rgba(255,255,255,0.1)" : colors.border,
          backgroundColor: aurora ? "transparent" : gilded ? alpha(colors.accent, dark ? "14" : "1A") : dark ? "rgba(255,255,255,0.05)" : colors.surface,
          opacity: disabled ? motion.disabledOpacity : 1,
          transform: [{ scale: pressed ? motion.pressScale.pill : 1 }],
        })}
      >
        {aurora ? (
          <LinearGradient colors={[gradients.aurora[0], gradients.aurora[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={box}>
            {inner}
          </LinearGradient>
        ) : (
          <View style={[box, { paddingLeft: spacing.md + 1, paddingRight: onClear ? spacing.md + 21 : spacing.md + 1, minHeight: HEIGHT - 2 }]}>{inner}</View>
        )}
      </Pressable>
      {onClear ? (
        // A separate button next to the chip (a button inside a button can't be reached).
        <Pressable
          onPress={onClear}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.ui.clearLabel", "Clear {label}", { label })}
          hitSlop={hitSlopFor(24)}
          style={{ position: "absolute", right: spacing.sm, top: 0, bottom: 0, justifyContent: "center" }}
        >
          <Icon name="close" size={14} color={fg} />
        </Pressable>
      ) : null}
    </View>
  );
}
