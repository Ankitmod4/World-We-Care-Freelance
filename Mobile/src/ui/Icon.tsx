import type { ComponentProps } from "react";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTheme } from "@/theme";

/** Material icon names (same set as MUI's @mui/icons-material, snake/kebab-case). */
export type IconName = ComponentProps<typeof MaterialIcons>["name"];

export interface IconProps {
  name: IconName;
  size?: number;
  /** Defaults to the muted text colour from the theme. */
  color?: ComponentProps<typeof MaterialIcons>["color"];
}

/**
 * The app's single icon component (Material icons via @expo/vector-icons).
 * Decorative by default; give the wrapping pressable the accessibility label.
 */
export function Icon({ name, size = 22, color }: IconProps) {
  const { colors } = useTheme();
  return (
    <MaterialIcons
      name={name}
      size={size}
      color={color ?? colors.textMuted}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
