import type { ReactNode } from "react";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";

type PillTone = "brand" | "accent" | "warning" | "success" | "danger" | "neutral";

/** Small uppercase label pill — "You", "Featured", "Pending" (the web's 10.5px pills). */
export function Pill({ label, tone = "brand", style }: { label: string; tone?: PillTone; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const map = {
    brand: [colors.brandSoft, colors.brandInk],
    accent: [colors.accentSoft, colors.accentInk],
    warning: [colors.warningSoft, colors.warningInk],
    success: [colors.successSoft, colors.successInk],
    danger: [colors.dangerSoft, colors.dangerInk],
    neutral: [colors.surfaceHover, colors.textMuted],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[{ backgroundColor: bg, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }, style]}>
      <AppText style={{ color: fg, fontSize: 10.5, lineHeight: 14, fontWeight: "700", letterSpacing: 0.8 }}>
        {label.toUpperCase()}
      </AppText>
    </View>
  );
}

/** Selectable chip (filters, categories): brand fill when selected, glass outline otherwise. */
export function Chip({
  label,
  selected,
  onPress,
  leading,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  leading?: ReactNode;
}) {
  const { colors, glass, reduceTransparency } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        minHeight: 36,
        paddingHorizontal: 14,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: selected ? colors.brand : reduceTransparency ? colors.border : glass.edge,
        backgroundColor: selected ? colors.brand : pressed ? glass.pressed : reduceTransparency ? colors.surface : glass.card,
      })}
    >
      {leading}
      <AppText variant="label" style={{ fontSize: 13, color: selected ? colors.onBrand : colors.textMuted }}>
        {label}
      </AppText>
    </Pressable>
  );
}
