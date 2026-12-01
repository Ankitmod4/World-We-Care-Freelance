import { useEffect, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { create } from "zustand";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";

type ToastTone = "info" | "success" | "danger";

interface ToastState {
  message: string | null;
  tone: ToastTone;
  key: number;
  show: (message: string, tone?: ToastTone) => void;
  hide: () => void;
}

/** Call `toast("Report sent")` from anywhere. One at a time; the newest replaces the last. */
export const useToastStore = create<ToastState>((set) => ({
  message: null,
  tone: "info",
  key: 0,
  show: (message, tone = "info") => set((s) => ({ message, tone, key: s.key + 1 })),
  hide: () => set({ message: null }),
}));

export const toast = (message: string, tone?: ToastTone) => useToastStore.getState().show(message, tone);

/**
 * Mounted once (AppProviders). Bottom-centred above the tab bar, like the
 * web's toasts: solid success/danger fills, inverted text-on-surface for info.
 */
export function ToastHost() {
  const { colors, shadow, motion, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const { message, tone, key, hide } = useToastStore();
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!message) return;
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: reduceMotion ? 0 : motion.normal, useNativeDriver: true }).start();
    const t = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: reduceMotion ? 0 : motion.normal, useNativeDriver: true }).start(
        () => hide(),
      );
    }, 2600);
    return () => clearTimeout(t);
  }, [key, message, opacity, hide, motion, reduceMotion]);

  if (!message) return null;

  const bg = tone === "success" ? colors.success : tone === "danger" ? colors.danger : colors.text;
  const fg = tone === "success" ? colors.onSuccess : tone === "danger" ? colors.onDanger : colors.surface;

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { justifyContent: "flex-end", alignItems: "center" }]}>
      <Animated.View
        accessibilityLiveRegion="polite"
        style={{
          opacity,
          marginBottom: insets.bottom + 84,
          marginHorizontal: 24,
          maxWidth: 384,
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderRadius: 12,
          backgroundColor: bg,
          boxShadow: shadow.elevated,
        }}
      >
        <AppText variant="bodySmall" style={{ color: fg, fontWeight: "500" }}>
          {message}
        </AppText>
      </Animated.View>
    </View>
  );
}
