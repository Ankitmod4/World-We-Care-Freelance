import { ActivityIndicator, Pressable, StyleSheet, View, type PressableProps } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Icon, type IconName } from "./Icon";

export interface GradientButtonProps extends Omit<PressableProps, "children"> {
  title: string;
  loading?: boolean;
  /** Label while busy ("Saving…"). Defaults to a spinner. */
  loadingTitle?: string;
  icon?: IconName;
  /** [strong, deep]. Defaults to the brand hero gradient. White text must pass on the first stop. */
  gradient?: readonly [string, string];
}

/** Primary call to action (Design.md §5): 14 radius, gradient fill, bold white label, scale on press. */
export function GradientButton({ title, loading, loadingTitle, icon, gradient, disabled, style, ...rest }: GradientButtonProps) {
  const { colors, radius, spacing, motion } = useTheme();
  const isDisabled = disabled || loading;
  const stops = gradient ?? [colors.heroStart, colors.heroEnd];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      style={(state) => [
        {
          borderRadius: radius.lg,
          overflow: "hidden",
          // Still clearly in the page's colour while it waits for the form to be filled in.
          opacity: isDisabled ? 0.7 : 1,
          transform: [{ scale: state.pressed && !isDisabled ? motion.pressScale.button : 1 }],
        },
        typeof style === "function" ? style(state) : style,
      ]}
      {...rest}
    >
      <LinearGradient
        colors={[stops[0], stops[1]]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.fill, { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }]}
      >
        <View style={styles.content}>
          {loading && !loadingTitle ? (
            <ActivityIndicator color={colors.onHero} />
          ) : (
            <>
              {icon ? <Icon name={icon} size={18} color={colors.onHero} /> : null}
              <AppText variant="label" style={{ color: colors.onHero, fontWeight: "700", fontSize: 15, flexShrink: 1, textAlign: "center" }}>
                {loading && loadingTitle ? loadingTitle : title}
              </AppText>
            </>
          )}
        </View>
      </LinearGradient>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { minHeight: 50, justifyContent: "center" },
  content: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
});
