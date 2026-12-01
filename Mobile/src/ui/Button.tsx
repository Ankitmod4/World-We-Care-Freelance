import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View, type PressableProps } from "react-native";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

export interface ButtonProps extends Omit<PressableProps, "children"> {
  title: string;
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  /** Optional leading icon (an <Icon/>). */
  icon?: ReactNode;
}

/** Heights and radii match the web's button sizes (button.tsx): 32/10, 40/12, 48/14. */
const SIZES: Record<Size, { height: number; radius: number; padX: number }> = {
  sm: { height: 34, radius: 10, padX: 12 },
  md: { height: 42, radius: 12, padX: 16 },
  lg: { height: 50, radius: 14, padX: 20 },
};

export function Button({
  title,
  variant = "primary",
  size = "lg",
  loading,
  icon,
  disabled,
  style,
  ...rest
}: ButtonProps) {
  const { colors, glass, shadow, reduceTransparency } = useTheme();
  const isDisabled = disabled || loading;
  const s = SIZES[size];

  const bg = {
    primary: colors.brand,
    // Secondary is glass: it sits on glass cards and ambient backgrounds.
    secondary: reduceTransparency ? colors.surfaceMuted : glass.strong,
    ghost: "transparent",
    danger: colors.danger,
  }[variant];
  const fg = {
    primary: colors.onBrand,
    secondary: colors.text,
    ghost: colors.brand,
    danger: colors.onDanger,
  }[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      style={(state) => [
        styles.base,
        {
          minHeight: s.height,
          borderRadius: s.radius,
          paddingHorizontal: s.padX,
          backgroundColor: bg,
          borderColor: variant === "secondary" ? (reduceTransparency ? colors.border : glass.edge) : "transparent",
          opacity: isDisabled ? 0.55 : 1,
          transform: [{ scale: state.pressed && !isDisabled ? 0.98 : 1 }],
        },
        variant === "primary" && !isDisabled ? { boxShadow: shadow.brand } : null,
        state.pressed && variant !== "primary" && variant !== "danger" ? { backgroundColor: glass.pressed } : null,
        typeof style === "function" ? style(state) : style,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon}
          <AppText variant="label" style={{ color: fg, fontSize: size === "sm" ? 13 : 15 }}>
            {title}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: "center", justifyContent: "center", borderWidth: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
});
