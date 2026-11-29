import type { ReactNode } from "react";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import { alpha, useTheme } from "@/theme";

export interface CardProps {
  children: ReactNode;
  /** Makes the card tappable (scale 0.985 + tinted border while pressed). */
  onPress?: () => void;
  accessibilityLabel?: string;
  /** Tint for the pressed border / optional tinted background. */
  color?: string;
  /** Fills the card with color + "0D" (soft wash) instead of `surface`. */
  tinted?: boolean;
  padding?: number;
  style?: StyleProp<ViewStyle>;
}

/** Base card (Design.md §7): surface, 1px border, radius 18. */
export function Card({ children, onPress, accessibilityLabel, color, tinted, padding, style }: CardProps) {
  const { colors, spacing, radius } = useTheme();
  const base: ViewStyle = {
    backgroundColor: tinted && color ? alpha(color, "0D") : colors.surface,
    borderWidth: 1,
    borderColor: tinted && color ? alpha(color, "40") : colors.border,
    borderRadius: radius.xl - 2,
    padding: padding ?? spacing.md,
    gap: spacing.sm,
  };

  if (!onPress) return <View style={[base, style]}>{children}</View>;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        base,
        pressed ? { transform: [{ scale: 0.985 }], borderColor: alpha(color ?? colors.brand, "AA") } : null,
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}
