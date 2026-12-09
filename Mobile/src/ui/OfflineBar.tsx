/**
 * "You're offline" strip under the whole app. It takes its own space, so it
 * never covers a button, and only informs: requests are still tried.
 */
import { useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";
import { useNetworkState } from "expo-network";
import { SafeAreaInsetsContext, useSafeAreaInsets } from "react-native-safe-area-context";
import { queryClient } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Icon } from "./Icon";

/** Switching between Wi-Fi and mobile data drops the connection for a moment; don't flash for that. */
const DELAY_MS = 2_000;

function useOffline() {
  const lost = useNetworkState().isConnected === false;
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (!lost) return;
    const timer = setTimeout(() => setOffline(true), DELAY_MS);
    return () => {
      clearTimeout(timer);
      setOffline(false);
      // Back online: load whatever failed or went stale meanwhile.
      void queryClient.refetchQueries({ type: "active", stale: true });
    };
  }, [lost]);
  return offline;
}

export function OfflineFrame({ children }: { children: ReactNode }) {
  const { colors, spacing, scheme, gold } = useTheme();
  const dark = scheme === "dark";
  const t = useT();
  const insets = useSafeAreaInsets();
  const offline = useOffline();
  return (
    <View style={{ flex: 1 }}>
      {/* The strip sits in the bottom safe area, so the app above it must not leave room for that too. */}
      <SafeAreaInsetsContext.Provider value={offline ? { ...insets, bottom: 0 } : insets}>
        <View style={{ flex: 1 }}>{children}</View>
      </SafeAreaInsetsContext.Provider>
      {offline ? (
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: spacing.sm,
            paddingTop: spacing.sm,
            paddingBottom: spacing.sm + insets.bottom,
            paddingHorizontal: spacing.lg,
            backgroundColor: dark ? "#16142c" : colors.surface,
            borderTopWidth: 1,
            borderTopColor: dark ? "rgba(255,255,255,0.08)" : colors.border,
          }}
        >
          <Icon name="wifi-off" size={18} color={gold} />
          <AppText variant="label" style={{ flexShrink: 1, fontWeight: "500" }}>
            {t("mobile.ui.offline", "You're offline. Check your connection.")}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}
