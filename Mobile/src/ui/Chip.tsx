import { Pressable, View } from "react-native";
import { useT } from "@/lib/i18n";
import { alpha, useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Icon } from "./Icon";

export interface ChipProps {
  label: string;
  /** #RRGGBB tint. Inactive: color+"12" fill, color+"55" border. Active: filled. */
  color: string;
  /** Fill used when active (must carry white text). Defaults to `color`. */
  activeColor?: string;
  /** Text colour when inactive (readable variant of `color`). */
  textColor?: string;
  active?: boolean;
  emoji?: string;
  count?: number;
  /** Shows a ✕ inside the pill to clear the selection. */
  onClear?: () => void;
  onPress?: () => void;
}

/** Filter / choice pill (Design.md §6). */
export function Chip({ label, color, activeColor, textColor, active = false, emoji, count, onClear, onPress }: ChipProps) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const fill = activeColor ?? color;
  const fg = active ? colors.onHero : textColor ?? color;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={count !== undefined ? `${label}, ${count}` : label}
      hitSlop={spacing.xs}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xs + spacing.xxs,
        paddingHorizontal: spacing.md,
        paddingVertical: 7,
        minHeight: 34,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: active ? fill : alpha(color, "55"),
        backgroundColor: active ? fill : alpha(color, "12"),
        transform: [{ scale: pressed ? 0.97 : 1 }],
      })}
    >
      {emoji ? <AppText style={{ fontSize: 14, lineHeight: 18 }}>{emoji}</AppText> : null}
      <AppText style={{ fontSize: 13, lineHeight: 18, fontWeight: "700", color: fg }}>{label}</AppText>
      {count !== undefined ? (
        <AppText style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: active ? colors.onHeroMuted : colors.textMuted }}>
          {count}
        </AppText>
      ) : null}
      {onClear ? (
        <Pressable onPress={onClear} accessibilityRole="button" accessibilityLabel={t("mobile.ui.clearLabel", "Clear {label}", { label })} hitSlop={spacing.sm}>
          <View>
            <Icon name="close" size={16} color={fg} />
          </View>
        </Pressable>
      ) : null}
    </Pressable>
  );
}
