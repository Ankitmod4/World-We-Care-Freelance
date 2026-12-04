/**
 * Calm motion primitives (Design.md §12): entrance fade + rise, and a gently
 * pulsing skeleton block. Both honour Reduce Motion (final state, still) and
 * use the native driver for opacity / transform.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { Animated, Platform, View, type DimensionValue, type StyleProp, type ViewStyle } from "react-native";
import { useReducedMotion, useTheme } from "@/theme";

const nativeDriver = Platform.OS !== "web";

export interface FadeInProps {
  children: ReactNode;
  /** Stagger in ms (e.g. index * 60 for a list's first few rows). */
  delay?: number;
  style?: StyleProp<ViewStyle>;
}

/** Fades in while rising 16pt over ~450ms. Still with Reduce Motion. */
export function FadeIn({ children, delay = 0, style }: FadeInProps) {
  const { motion } = useTheme();
  const reduce = useReducedMotion();
  const v = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduce) {
      v.setValue(1);
      return;
    }
    const anim = Animated.timing(v, { toValue: 1, duration: motion.duration.entrance, delay, useNativeDriver: nativeDriver });
    anim.start();
    return () => anim.stop();
  }, [reduce, delay, v, motion.duration.entrance]);

  return (
    <Animated.View
      style={[
        style,
        reduce
          ? null
          : { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [motion.rise, 0] }) }] },
      ]}
    >
      {children}
    </Animated.View>
  );
}

export interface SkeletonProps {
  width?: DimensionValue;
  height?: number;
  /** Corner radius; defaults to a small rounded bar. */
  rounded?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Placeholder block for first loads where a layout preview helps (cards,
 * rails). Pulses slowly; static with Reduce Motion. Hidden from screen readers.
 */
export function Skeleton({ width = "100%", height = 12, rounded, style }: SkeletonProps) {
  const { colors, radius, scheme } = useTheme();
  const reduce = useReducedMotion();
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reduce) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.55, duration: 900, useNativeDriver: nativeDriver }),
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: nativeDriver }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, pulse]);

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width, height, borderRadius: rounded ?? radius.sm, backgroundColor: scheme === "dark" ? colors.surfaceHover : colors.border, opacity: pulse }, style]}
    />
  );
}

/** A card-shaped skeleton: art block, then two text bars. */
export function SkeletonCard({ artHeight = 120 }: { artHeight?: number }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm }}
    >
      <Skeleton height={artHeight} rounded={radius.tile} />
      <Skeleton width="70%" height={14} />
      <Skeleton width="45%" height={12} />
    </View>
  );
}
