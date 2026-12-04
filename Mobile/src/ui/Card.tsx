import type { ReactNode } from "react";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import { alpha, usePageColor, useTheme, useTintedFill } from "@/theme";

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

/**
 * Base card (Design.md §7): surface, 1px border, radius 18. Put actions in a
 * footer row that is a sibling of a tappable card, never inside it.
 */
export function Card({ children, onPress, accessibilityLabel, color, tinted, padding, style }: CardProps) {
  const { colors, spacing, radius, motion, tint } = useTheme();
  const tintedFill = useTintedFill();
  const colored = usePageColor();
  const base: ViewStyle = {
    backgroundColor: tinted && color ? tintedFill(color, tint.wash) : colors.surface,
    borderWidth: 1,
    borderColor: tinted && color && !colored ? alpha(color, tint.border) : colors.border,
    borderRadius: radius.card,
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
        pressed ? { transform: [{ scale: motion.pressScale.card }], borderColor: alpha(color ?? colors.brand, tint.pressed) } : null,
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}
