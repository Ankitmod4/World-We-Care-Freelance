import { useEffect, useRef } from "react";
import { Animated, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { create } from "zustand";
import { useReducedMotion, useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Icon } from "./Icon";

type ToastTone = "success" | "error" | "info";

interface ToastState {
  message: string | null;
  tone: ToastTone;
  /** Changes on every show, so the same message twice still restarts the timer. */
  key: number;
  show: (message: string, tone?: ToastTone) => void;
  hide: () => void;
}

const useToastStore = create<ToastState>((set) => ({
  message: null,
  tone: "info",
  key: 0,
  show: (message, tone = "info") => set((s) => ({ message, tone, key: s.key + 1 })),
  hide: () => set({ message: null }),
}));

/** Show a short message: toast("Saved ✨", "success"). Errors should use the server's human message. */
export function toast(message: string, tone: ToastTone = "info") {
  useToastStore.getState().show(message, tone);
}

/** Renders the current toast. Mounted once in AppProviders. Fades + rises in (still with Reduce Motion). */
export function ToastHost() {
  const { colors, spacing, radius, motion, elevation, scheme, gold } = useTheme();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const { message, tone, key, hide } = useToastStore();
  const enter = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(hide, motion.duration.toast);
    return () => clearTimeout(t);
  }, [message, key, hide, motion.duration.toast]);

  useEffect(() => {
    if (!message) return;
    if (reduce) {
      enter.setValue(1);
      return;
    }
    enter.setValue(0);
    const anim = Animated.timing(enter, { toValue: 1, duration: motion.duration.base, useNativeDriver: Platform.OS !== "web" });
    anim.start();
    return () => anim.stop();
  }, [message, key, reduce, enter, motion.duration.base]);

  if (!message) return null;

  const icon = { success: "check-circle", error: "error-outline", info: "info-outline" } as const;
  const tint = { success: colors.success, error: colors.danger, info: gold }[tone];

  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", left: spacing.lg, right: spacing.lg, bottom: insets.bottom + 96, alignItems: "center" }}
    >
      <Animated.View
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        style={{
          maxWidth: 480,
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.sm,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.md,
          borderRadius: radius.lg + 2,
          backgroundColor: scheme === "dark" ? "#22203c" : colors.surface,
          borderWidth: 1,
          borderColor: scheme === "dark" ? "rgba(255,255,255,0.1)" : colors.border,
          shadowColor: colors.shadow,
          ...elevation.lg,
          opacity: enter,
          transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [motion.rise / 2, 0] }) }],
        }}
      >
        <Icon name={icon[tone]} size={20} color={tint} />
        <AppText style={{ flexShrink: 1, fontWeight: "600" }}>{message}</AppText>
      </Animated.View>
    </View>
  );
}
