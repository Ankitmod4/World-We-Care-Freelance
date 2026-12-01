import type { ReactNode } from "react";
import { Pressable, type StyleProp, type ViewStyle } from "react-native";
import { useTheme } from "@/theme";
import { Icon, type IconName } from "./icons/Icon";

export interface IconButtonProps {
  icon: IconName;
  /** Required: icon-only buttons need a spoken label. */
  label: string;
  onPress?: () => void;
  onLongPress?: () => void;
  color?: string;
  size?: number;
  /** Glass circle behind the icon (floating buttons on headers/media). */
  filled?: boolean;
  disabled?: boolean;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** 44pt hit area, quiet by default; `filled` gives it a glass circle. */
export function IconButton({
  icon,
  label,
  onPress,
  onLongPress,
  color,
  size = 22,
  filled,
  disabled,
  children,
  style,
}: IconButtonProps) {
  const { colors, glass, reduceTransparency } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      hitSlop={6}
      disabled={disabled}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        {
          minWidth: 44,
          height: 44,
          borderRadius: 22,
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          gap: 6,
          opacity: disabled ? 0.45 : 1,
          backgroundColor: pressed ? glass.pressed : filled ? (reduceTransparency ? colors.surface : glass.strong) : "transparent",
          borderWidth: filled ? 1 : 0,
          borderColor: glass.edge,
        },
        style,
      ]}
    >
      <Icon name={icon} size={size} color={color ?? colors.textMuted} />
      {children}
    </Pressable>
  );
}
