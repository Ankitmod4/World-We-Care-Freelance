import { useEffect } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { create } from "zustand";
import { useTheme } from "@/theme";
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

/** Renders the current toast. Mounted once in AppProviders. */
export function ToastHost() {
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const { message, tone, key, hide } = useToastStore();

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(hide, 3200);
    return () => clearTimeout(t);
  }, [message, key, hide]);

  if (!message) return null;

  const icon = { success: "check-circle", error: "error-outline", info: "info-outline" } as const;
  const tint = { success: colors.success, error: colors.danger, info: colors.brand }[tone];

  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", left: spacing.lg, right: spacing.lg, bottom: insets.bottom + 72, alignItems: "center" }}
    >
      <View
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        style={{
          maxWidth: 480,
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.sm,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.md,
          borderRadius: radius.lg,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.borderStrong,
          shadowColor: colors.scrim,
          shadowOpacity: 0.35,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 6 },
          elevation: 6,
        }}
      >
        <Icon name={icon[tone]} size={20} color={tint} />
        <AppText style={{ flexShrink: 1, fontWeight: "600" }}>{message}</AppText>
      </View>
    </View>
  );
}
