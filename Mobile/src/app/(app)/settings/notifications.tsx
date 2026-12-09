/**
 * Settings → Notifications: push notifications on this device (OS permission
 * and this device's opt-in), and a way into the notifications list.
 */
import { ActivityIndicator, View } from "react-native";
import { router } from "expo-router";
import { SettingsCard, SettingsRow } from "@/features/profile";
import { usePushStatus } from "@/features/notifications";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Page, Toggle } from "@/ui";

export default function NotificationSettingsScreen() {
  const { colors, spacing, gold } = useTheme();
  const t = useT();
  const push = usePushStatus();

  let subtitle: string;
  if (push.loading) subtitle = t("mobile.notifications.pushChecking", "Checking…");
  else if (push.permission === "unsupported") subtitle = push.unsupportedReason ?? t("mobile.notifications.pushNotAvailable", "Not available on this device");
  else if (push.permission === "denied") subtitle = t("mobile.notifications.pushBlocked", "Blocked in your device settings");
  else if (push.enabled) subtitle = t("mobile.notifications.pushOn", "On for this device");
  else if (push.optedOut) subtitle = t("mobile.notifications.pushOff", "Off for this device");
  else subtitle = t("mobile.notifications.pushOffHint", "Off. Turn on to get replies, follows and updates");

  const trailing =
    push.loading || push.busy ? (
      <ActivityIndicator color={gold} accessibilityLabel={t("mobile.notifications.pushUpdatingA11y", "Updating push notifications")} />
    ) : push.permission === "denied" ? (
      <Button
        title={t("mobile.notifications.pushOpenSettings", "Open settings")}
        variant="tonal"
        size="sm"
        onPress={push.openSystemSettings}
        accessibilityLabel={t("mobile.notifications.pushOpenSettingsA11y", "Open system settings to allow notifications")}
      />
    ) : push.permission === "unsupported" ? undefined : (
      <Toggle value={push.enabled} onValueChange={(on) => void push.setEnabled(on)} accessibilityLabel={t("mobile.notifications.pushTitle", "Push notifications")} />
    );

  return (
    <Page area="notifications" title={t("mobile.settings.notifications", "Notifications")} back>
      <SettingsCard>
        <SettingsRow title={t("mobile.notifications.pushTitle", "Push notifications")} subtitle={subtitle} trailing={trailing} />
        <SettingsRow
          title={t("mobile.settings.digest", "Daily digest email")}
          subtitle={t("mobile.settings.digestHint", "A morning note with today's reflection")}
          onPress={() => router.push("/settings/digest")}
        />
        <SettingsRow title={t("mobile.settings.seeNotifications", "See your notifications")} onPress={() => router.push("/notifications")} last />
      </SettingsCard>
      {push.error ? (
        <AppText style={{ color: colors.danger, fontSize: 13.5, lineHeight: 18 }} accessibilityLiveRegion="polite">
          {push.error}
        </AppText>
      ) : null}
      <View style={{ paddingHorizontal: spacing.xs }}>
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {t("mobile.settings.notificationsHint", "Replies, follows, messages and updates about things you started. You can turn push off any time; the list in the app always keeps them.")}
        </AppText>
      </View>
    </Page>
  );
}
