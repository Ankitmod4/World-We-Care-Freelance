import { ActivityIndicator, Pressable, StyleSheet, View, type PressableProps } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";

export interface GradientButtonProps extends Omit<PressableProps, "children"> {
  title: string;
  loading?: boolean;
}

/** The primary call to action, filled with the brand hero gradient. */
export function GradientButton({ title, loading, disabled, style, ...rest }: GradientButtonProps) {
  const { colors, radius, spacing } = useTheme();
  const isDisabled = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      style={(state) => [
        { borderRadius: radius.lg, overflow: "hidden", opacity: isDisabled ? 0.6 : state.pressed ? 0.88 : 1 },
        typeof style === "function" ? style(state) : style,
      ]}
      {...rest}
    >
      <LinearGradient
        colors={[colors.heroStart, colors.heroEnd]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.fill, { paddingHorizontal: spacing.lg }]}
      >
        <View style={styles.content}>
          {loading ? (
            <ActivityIndicator color={colors.onHero} />
          ) : (
            <AppText variant="label" style={{ color: colors.onHero }}>
              {title}
            </AppText>
          )}
        </View>
      </LinearGradient>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { minHeight: 52, justifyContent: "center" },
  content: { alignItems: "center", justifyContent: "center" },
});
