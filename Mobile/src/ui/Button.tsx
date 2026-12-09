import { ActivityIndicator, Pressable, StyleSheet, View, type PressableProps } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { alpha, statusColors, useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Icon, type IconName } from "./Icon";

/**
 * Buttons from the screen designs:
 *  - primary:   gold gradient, dark label (the main action on a screen)
 *  - aurora:    violet gradient, white label (Follow, Join, secondary actions)
 *  - secondary: glass, plain label (Log in, Decline, Cancel)
 *  - tonal:     gold outline pill, gold label (Follow on a post, Translate, Remind me)
 *  - ghost:     gold text only (links: "Mark all read", "Change cover")
 *  - danger:    soft-alert fill and outline (Block, End, Call emergency services)
 */
type Variant = "primary" | "aurora" | "secondary" | "tonal" | "ghost" | "danger";

export interface ButtonProps extends Omit<PressableProps, "children"> {
  title: string;
  variant?: Variant;
  loading?: boolean;
  /** Label while busy ("Saving…"). Defaults to a spinner. */
  loadingTitle?: string;
  icon?: IconName;
  /** Kept for older call sites: a red `color` turns the button into `danger`. Other colours are ignored. */
  color?: string;
  /** Overrides the label colour for tonal / ghost / secondary. */
  textColor?: string;
  /** md 50 high; sm 36 pill; xs 30 pill (Follow on a post). */
  size?: "md" | "sm" | "xs";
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
  const { colors, radius, spacing, scheme, motion, gradients, gold } = useTheme();
  const isDisabled = disabled || loading;
  const small = size !== "md";
  const tiny = size === "xs";
  const red = [colors.danger, statusColors.danger, "#EF4444", "#DC2626"].includes(color ?? textColor ?? "");
  const kind: Variant = red && variant !== "ghost" ? "danger" : variant;
  const dark = scheme === "dark";

  const fg = {
    primary: colors.onAccent,
    aurora: "#ffffff",
    secondary: textColor ?? colors.text,
    tonal: textColor ?? gold,
    ghost: red ? colors.danger : (textColor ?? gold),
    danger: colors.danger,
  }[kind];
  const bg = {
    primary: "transparent",
    aurora: "transparent",
    secondary: colors.glass,
    tonal: alpha(colors.accent, dark ? "14" : "1F"),
    ghost: "transparent",
    danger: colors.dangerSoft,
  }[kind];
  const border = {
    primary: "transparent",
    aurora: "transparent",
    secondary: dark ? "rgba(255,255,255,0.1)" : colors.border,
    tonal: alpha(colors.accent, dark ? "66" : "99"),
    ghost: "transparent",
    danger: alpha(colors.danger, dark ? "55" : "40"),
  }[kind];
  const gradient = kind === "primary" ? gradients.gold : kind === "aurora" ? gradients.aurora : null;
  const height = tiny ? 30 : small ? 34 : 48;
  const r = small ? radius.pill : radius.lg;

  const content =
    loading && !loadingTitle ? (
      <ActivityIndicator color={fg} />
    ) : (
      <View style={styles.row}>
        {icon ? <Icon name={icon} size={small ? 16 : 18} color={fg} /> : null}
        <AppText style={{ color: fg, fontWeight: "600", fontSize: tiny ? 12.5 : small ? 13 : 15, lineHeight: small ? 17 : 20, flexShrink: 1, textAlign: "center" }}>
          {loading && loadingTitle ? loadingTitle : title}
        </AppText>
      </View>
    );

  const pad = { paddingHorizontal: tiny ? spacing.md : small ? spacing.md + 2 : spacing.lg, paddingVertical: tiny ? 0 : spacing.xs };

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
          minHeight: height,
          backgroundColor: bg,
          borderColor: border,
          borderWidth: gradient || kind === "ghost" ? 0 : 1,
          borderRadius: r,
          // A waiting gold button stays clearly gold: faded, not muddied by the dark page behind it.
          opacity: isDisabled ? (gradient && dark ? 0.72 : motion.disabledOpacity) : 1,
          transform: [{ scale: state.pressed && !isDisabled ? motion.pressScale.button : 1 }],
          ...(gradient ? { overflow: "hidden" as const } : pad),
          ...(kind === "primary" && !isDisabled && !small ? { boxShadow: `0 8px 24px -10px ${dark ? "rgba(240,203,130,0.55)" : "rgba(196,150,60,0.45)"}` } : null),
          ...(kind === "aurora" && !isDisabled && !small ? { boxShadow: "0 8px 24px -10px rgba(139,124,255,0.55)" } : null),
        },
        typeof style === "function" ? style(state) : style,
      ]}
      {...rest}
    >
      {gradient ? (
        <LinearGradient colors={[gradient[0], gradient[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.fill, pad, { minHeight: height }]}>
          {content}
        </LinearGradient>
      ) : (
        content
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: "center", justifyContent: "center" },
  fill: { alignSelf: "stretch", alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, maxWidth: "100%" },
});
