import { ActivityIndicator, Pressable, StyleSheet, View, type PressableProps } from "react-native";
import { alpha, mix, readableText, statusColors, usePageColor, useSoftLook, useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Icon, type IconName } from "./Icon";

/**
 * Design.md §5:
 *  - primary:   solid fill, white text
 *  - secondary: 1.5px tinted outline (color + "55"), transparent, plain text
 *  - tonal:     small action pill look (color + "1A" fill, coloured text)
 *  - ghost:     text only
 *  - danger:    red outline (always confirm first)
 */
type Variant = "primary" | "secondary" | "tonal" | "ghost" | "danger";

export interface ButtonProps extends Omit<PressableProps, "children"> {
  title: string;
  variant?: Variant;
  loading?: boolean;
  /** Label while busy ("Saving…"). Defaults to a spinner. */
  loadingTitle?: string;
  icon?: IconName;
  /** Area tint (#RRGGBB). Defaults to the brand colour. */
  color?: string;
  /** Text colour for tonal/ghost/secondary when `color` is too light to read. */
  textColor?: string;
  size?: "md" | "sm";
}

export function Button({
  title,
  variant = "primary",
  loading,
  loadingTitle,
  icon,
  color,
  textColor,
  size = "md",
  disabled,
  style,
  ...rest
}: ButtonProps) {
  const { colors, radius, spacing, scheme, motion } = useTheme();
  const isDisabled = disabled || loading;
  const tint = color ?? colors.brand;
  // Coloured labels (tonal / ghost) must stay readable even when `color` is a pale area tone.
  const tintText = color ? readableText(color, scheme) : colors.brand;

  const small = size === "sm";
  // Coloured pages: small main buttons repeat down lists, so they get a soft tint;
  // the rest are neutral with a coloured icon. Warnings keep their colour throughout.
  const warning = variant === "danger" || [colors.danger, statusColors.danger].includes(textColor ?? color ?? "");
  const colored = !!usePageColor() && !warning;
  const soft = useSoftLook()(tint);
  const softPrimary = colored && small && variant === "primary";

  const bg = {
    primary: softPrimary ? soft.fill : tint,
    secondary: "transparent",
    tonal: colored ? mix(colors.surface, tint, 0.18) : alpha(tint, "1A"),
    ghost: "transparent",
    danger: "transparent",
  }[variant];
  const border = {
    primary: "transparent",
    secondary: colored ? colors.borderStrong : alpha(tint, "55"),
    tonal: "transparent",
    ghost: "transparent",
    danger: alpha(colors.danger, "88"),
  }[variant];
  const fg = {
    primary: softPrimary ? soft.text : color ? colors.onHero : colors.onBrand,
    secondary: textColor ?? colors.text,
    tonal: textColor ?? tintText,
    ghost: textColor ?? tintText,
    danger: colors.danger,
  }[variant];

  const label = colored && icon && variant !== "primary" ? colors.text : fg;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      hitSlop={small ? spacing.xs : undefined}
      style={(state) => [
        styles.base,
        {
          minHeight: small ? 36 : 48,
          backgroundColor: bg,
          // Dark theme: main buttons glow softly in their own colour, with a glossy top edge.
          ...(scheme === "dark" && variant === "primary" && !softPrimary && !isDisabled ? { boxShadow: `0 8px 22px -8px ${tint}cc, inset 0 1px 0 rgba(255,255,255,0.28)` } : null),
          borderColor: border,
          borderWidth: variant === "secondary" || variant === "danger" ? 1.5 : 0,
          borderRadius: small ? radius.pill : radius.lg,
          paddingHorizontal: small ? spacing.md : spacing.lg,
          paddingVertical: spacing.xs,
          opacity: isDisabled ? motion.disabledOpacity : 1,
          transform: [{ scale: state.pressed && !isDisabled ? motion.pressScale.button : 1 }],
        },
        typeof style === "function" ? style(state) : style,
      ]}
      {...rest}
    >
      {loading && !loadingTitle ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon ? <Icon name={icon} size={small ? 16 : 18} color={variant === "secondary" && colored ? tintText : fg} /> : null}
          <AppText variant="label" style={{ color: label, fontWeight: "700", fontSize: small ? 13 : 15, flexShrink: 1, textAlign: "center" }}>
            {loading && loadingTitle ? loadingTitle : title}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, maxWidth: "100%" },
});
