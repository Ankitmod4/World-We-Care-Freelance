/**
 * Shown at start-up when the server can't be reached (no signal, server
 * down). Not the login screen: the member is most likely still signed in,
 * and sending them there would make them think they'd been logged out.
 * Tries again by itself when the connection comes back, and every so often.
 */
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useNetworkState } from "expo-network";
import { useT } from "@/lib/i18n";
import { alpha, useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { Icon } from "./Icon";

const RETRY_EVERY_MS = 15_000;

export function CantConnect({ retry }: { retry: () => Promise<unknown> }) {
  const { colors, spacing, typography } = useTheme();
  const t = useT();
  const connected = useNetworkState().isConnected;
  const [trying, setTrying] = useState(false);
  const busy = useRef(false);

  const attempt = useRef(async () => {});
  attempt.current = async () => {
    if (busy.current) return;
    busy.current = true;
    setTrying(true);
    try {
      await retry();
    } finally {
      busy.current = false;
      setTrying(false);
    }
  };

  // Back online: try straight away.
  useEffect(() => {
    if (connected) void attempt.current();
  }, [connected]);

  useEffect(() => {
    const timer = setInterval(() => void attempt.current(), RETRY_EVERY_MS);
    return () => clearInterval(timer);
  }, []);

  const offline = connected === false;
  return (
    <View style={{ flex: 1, backgroundColor: colors.ground, alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.md }}>
      <View style={{ width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center", backgroundColor: alpha(colors.brand, "1F") }}>
        <Icon name="wifi-off" size={34} color={colors.brand} />
      </View>
      <AppText style={typography.emptyTitle} align="center" accessibilityRole="header">
        {offline ? t("mobile.connect.offlineTitle", "You're offline") : t("mobile.connect.title", "Can't reach World We Care")}
      </AppText>
      <AppText align="center" tone="muted" accessibilityLiveRegion="polite">
        {offline
          ? t("mobile.connect.offlineMessage", "Connect to Wi-Fi or mobile data. We'll carry on as soon as you're back.")
          : t("mobile.connect.message", "This is usually brief. We'll keep trying, or you can try now.")}
      </AppText>
      <Button title={t("mobile.ui.tryAgain", "Try again")} loading={trying} loadingTitle={t("mobile.connect.trying", "Trying…")} onPress={() => void attempt.current()} />
    </View>
  );
}
