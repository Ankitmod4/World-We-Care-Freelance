/** Placeholder card shown while the first page of the feed loads. Gently pulses (static with Reduce Motion). */
import { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, View } from "react-native";
import { useTheme } from "@/theme";

function Bar({ width, height = 12 }: { width: number | `${number}%`; height?: number }) {
  const { colors, radius } = useTheme();
  return <View style={{ width, height, borderRadius: radius.sm, backgroundColor: colors.surfaceHover }} />;
}

export function PostSkeleton({ photo = false }: { photo?: boolean }) {
  const { colors, spacing, radius } = useTheme();
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce || cancelled) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 0.55, duration: 900, useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
        ]),
      );
      loop.start();
    });
    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, [pulse]);

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ opacity: pulse, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.xl, padding: spacing.md + spacing.xxs, gap: spacing.md }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.surfaceHover }} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Bar width="45%" height={14} />
          <Bar width="25%" />
        </View>
      </View>
      <View style={{ gap: spacing.sm }}>
        <Bar width="95%" />
        <Bar width="88%" />
        <Bar width="60%" />
      </View>
      {photo ? <View style={{ width: "100%", aspectRatio: 16 / 9, borderRadius: radius.lg, backgroundColor: colors.surfaceHover }} /> : null}
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <View style={{ width: 92, height: 40, borderRadius: radius.pill, backgroundColor: colors.surfaceHover }} />
        <View style={{ width: 64, height: 40, borderRadius: radius.pill, backgroundColor: colors.surfaceHover }} />
      </View>
    </Animated.View>
  );
}
