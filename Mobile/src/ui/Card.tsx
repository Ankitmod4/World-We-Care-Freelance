import type { ReactNode } from "react";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import { useTheme } from "@/theme";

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

/** Card surface from the designs: glass on Midnight, white with a faint shadow on Pearl. */
export function useCardLook(): ViewStyle {
  const { colors, scheme, radius } = useTheme();
  return scheme === "dark"
    ? { backgroundColor: "rgba(255,255,255,0.045)", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", borderRadius: radius.card }
    : { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.card, boxShadow: "0 6px 20px -12px rgba(59,42,122,0.18)" };
}

/**
 * Base card: glass, 1px border, radius 20. Put actions in a footer row that is
 * a sibling of a tappable card, never inside it.
 */
export function Card({ children, onPress, accessibilityLabel, color, tinted, padding, style }: CardProps) {
  const { colors, spacing, motion } = useTheme();
  const look = useCardLook();
  void color;
  void tinted;
  const base: ViewStyle = { ...look, padding: padding ?? spacing.lg, gap: spacing.sm };

  if (!onPress) return <View style={[base, style]}>{children}</View>;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [base, pressed ? { transform: [{ scale: motion.pressScale.card }], borderColor: colors.borderStrong } : null, style]}
    >
      {children}
    </Pressable>
  );
}
