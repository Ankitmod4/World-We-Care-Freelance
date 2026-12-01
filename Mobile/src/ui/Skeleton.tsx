import { useEffect, useRef } from "react";
import { Animated, type DimensionValue } from "react-native";
import { useTheme } from "@/theme";

/** A soft pulsing placeholder block. Static when Reduce Motion is on. */
export function Skeleton({
  width = "100%",
  height = 14,
  rounded = 8,
}: {
  width?: DimensionValue;
  height?: number;
  rounded?: number;
}) {
  const { colors, reduceMotion } = useTheme();
  const pulse = useRef(new Animated.Value(0.55)).current;

  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.55, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduceMotion]);

  return (
    <Animated.View
      style={{ width, height, borderRadius: rounded, backgroundColor: colors.surfaceHover, opacity: pulse }}
    />
  );
}
