import { Pressable, View } from "react-native";
import { useT } from "@/lib/i18n";
import { alpha, hitSlopFor, readableText, usePageColor, useSoftLook, useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Emoji } from "./Emoji";
import { Icon } from "./Icon";

export interface ChipProps {
  label: string;
  /** #RRGGBB tint. Inactive: color+"12" fill, color+"55" border. Active: filled. */
  color: string;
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
}

const HEIGHT = 34;

/** Filter / choice pill (Design.md §6). */
export function Chip({ label, color, activeColor, textColor, active = false, emoji, dot, count, onClear, onPress, disabled }: ChipProps) {
  const { colors, spacing, radius, scheme, typography, motion, tint } = useTheme();
  const t = useT();
  // On a coloured page chips are neutral with a coloured icon; the chosen one gets a soft tint.
  const colored = !!usePageColor();
  const soft = useSoftLook()(color);
  const fill = colored ? soft.fill : (activeColor ?? color);
  // Vivid area colours can be too light (or dark) for 13pt text; nudge them to AA when no textColor is given.
  const readable = textColor ?? readableText(color, scheme);
  const fg = active ? (colored ? soft.text : colors.onHero) : readable;
  const slop = hitSlopFor(HEIGHT);

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled: !!disabled }}
      accessibilityLabel={count !== undefined ? `${label}, ${count}` : label}
      // VoiceOver can't reach the ✕ nested inside this button, so offer it as an action.
      accessibilityActions={onClear ? [{ name: "clear", label: t("mobile.ui.clearLabel", "Clear {label}", { label }) }] : undefined}
      onAccessibilityAction={onClear ? (e) => e.nativeEvent.actionName === "clear" && onClear() : undefined}
      hitSlop={{ top: slop, bottom: slop, left: spacing.xxs, right: spacing.xxs }}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        maxWidth: "100%",
        gap: spacing.xs + spacing.xxs,
        paddingHorizontal: spacing.md,
        paddingVertical: 7,
        minHeight: HEIGHT,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: active ? (colored ? soft.border : fill) : colored ? colors.borderStrong : alpha(color, tint.borderStrong),
        backgroundColor: active ? fill : colored ? colors.surface : alpha(color, tint.chip),
        opacity: disabled ? motion.disabledOpacity : 1,
        transform: [{ scale: pressed ? motion.pressScale.pill : 1 }],
      })}
    >
      {emoji ? (
        <Emoji size={15} color={fg}>
          {emoji}
        </Emoji>
      ) : dot ? (
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: active ? fg : color }} />
      ) : null}
      <AppText style={[typography.chip, { color: colored && !active ? colors.text : fg, flexShrink: 1 }]}>{label}</AppText>
      {count !== undefined ? (
        <AppText style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: active ? (colored ? soft.text : colors.onHeroMuted) : colors.textMuted }}>
          {count}
        </AppText>
      ) : null}
      {onClear ? (
        <Pressable onPress={onClear} accessibilityRole="button" accessibilityLabel={t("mobile.ui.clearLabel", "Clear {label}", { label })} hitSlop={hitSlopFor(16)}>
          <View>
            <Icon name="close" size={16} color={fg} />
          </View>
        </Pressable>
      ) : null}
    </Pressable>
  );
}
