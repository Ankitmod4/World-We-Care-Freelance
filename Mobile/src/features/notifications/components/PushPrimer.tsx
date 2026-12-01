/**
 * One-time, friendly pre-prompt shown a few seconds after entering the
 * signed-in area (never on the sign-in screen, never as a cold-start OS
 * prompt). Only "Turn on" triggers the system permission dialog.
 */
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/lib/i18n";
import { areas, useTheme } from "@/theme";
import { AppText, Button, Card } from "@/ui";
import { usePushPrimer } from "../push";

export function PushPrimer() {
  const { spacing } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const { visible, busy, accept, dismiss } = usePushPrimer();
  if (!visible) return null;

  const tint = areas.notifications;
  return (
    <View
      pointerEvents="box-none"
      style={{ position: "absolute", left: 0, right: 0, bottom: insets.bottom + 72, paddingHorizontal: spacing.lg, alignItems: "center" }}
    >
      <View style={{ width: "100%", maxWidth: 520 }} accessibilityViewIsModal={false} accessibilityLiveRegion="polite">
        <Card color={tint.color} style={{ gap: spacing.sm }}>
          <AppText variant="cardTitle" accessibilityRole="header">
            {tint.emoji} {t("mobile.notifications.primerTitle", "Stay in the loop?")}
          </AppText>
          <AppText variant="caption" tone="muted">
            {t(
              "mobile.notifications.primerBody",
              "Get a gentle nudge when someone replies, follows you, or something you care about changes. You can turn this off any time in Settings.",
            )}
          </AppText>
          <View style={{ flexDirection: "row", gap: spacing.sm, justifyContent: "flex-end" }}>
            <Button 
              title={t("mobile.notifications.primerNotNow", "Not now")}
              variant="ghost"
              size="sm"
              disabled={busy}
              onPress={dismiss}
              accessibilityLabel={t("mobile.notifications.primerNotNowA11y", "Not now, don't turn on notifications")}
            />
            <Button
              title={t("mobile.notifications.primerTurnOn", "Turn on")}
              icon="notifications-active"
              color={tint.strong}
              size="sm"
              loading={busy}
              loadingTitle={t("mobile.notifications.primerTurningOn", "Turning on…")}
              onPress={() => void accept()}
              accessibilityLabel={t("mobile.notifications.primerTurnOnA11y", "Turn on push notifications")}
            />
          </View>
        </Card>
      </View>
    </View>
  );
}
