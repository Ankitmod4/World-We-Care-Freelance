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
import { useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { useCardLook } from "./Card";
import { Icon } from "./Icon";
import { PageBackground } from "./PageBackground";
import { StatusLayout, StatusTile } from "./StateViews";

const RETRY_EVERY_MS = 15_000;

export function CantConnect({ retry }: { retry: () => Promise<unknown> }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const card = useCardLook();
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
    <View style={{ flex: 1, backgroundColor: colors.ground }}>
      <PageBackground />
      <StatusLayout
        art={<StatusTile icon={offline ? "network-check" : "settings-input-antenna"} size={90} />}
        title={offline ? t("mobile.connect.offlineTitle", "You're offline") : t("mobile.connect.title", "Can't reach World We Care")}
        message={
          offline
            ? t("mobile.connect.offlineMessage2", "Connect to Wi-Fi or mobile data. We'll carry on by ourselves as soon as you're back.")
            : t("mobile.connect.message", "This is usually brief. We'll keep trying, or you can try now.")
        }
      >
        <Button title={t("mobile.ui.tryAgain", "Try again")} loading={trying} loadingTitle={t("mobile.connect.trying", "Trying…")} onPress={() => void attempt.current()} />
        <View style={[card, { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md + 2, paddingHorizontal: spacing.lg, borderRadius: 22 }]}>
          <Icon name="phone" size={18} color={colors.success} />
          <AppText style={{ flex: 1, fontSize: 13.5, lineHeight: 18 }}>
            {t("mobile.connect.helpOffline", "Need help now? Your phone can still call your local emergency number without the internet.")}
          </AppText>
        </View>
      </StatusLayout>
    </View>
  );
}
