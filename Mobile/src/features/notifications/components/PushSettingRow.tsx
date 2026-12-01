/**
 * Settings → App → "Push notifications": shows the OS permission state and
 * this device's opt-in, with "Open settings" when the OS has said no.
 */
import { ActivityIndicator, Switch, View } from "react-native";
import { useT } from "@/lib/i18n";
import { areas, useTheme } from "@/theme";
import { AppText, Button, ListRow } from "@/ui";
import { usePushStatus } from "../push";

export function PushSettingRow() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const push = usePushStatus();
  const tint = areas.notifications;

  let subtitle: string;
  if (push.loading) subtitle = t("mobile.notifications.pushChecking", "Checking…");
  else if (push.permission === "unsupported") subtitle = push.unsupportedReason ?? t("mobile.notifications.pushNotAvailable", "Not available on this device");
  else if (push.permission === "denied") subtitle = t("mobile.notifications.pushBlocked", "Blocked in your device settings");
  else if (push.enabled) subtitle = t("mobile.notifications.pushOn", "On for this device");
  else if (push.optedOut) subtitle = t("mobile.notifications.pushOff", "Off for this device");
  else subtitle = t("mobile.notifications.pushOffHint", "Off. Turn on to get replies, follows and updates");

  let trailing;
  if (push.loading || push.busy) {
    trailing = <ActivityIndicator color={tint.strong} accessibilityLabel={t("mobile.notifications.pushUpdatingA11y", "Updating push notifications")} />;
  } else if (push.permission === "denied") {
    trailing = (
      <Button
        title={t("mobile.notifications.pushOpenSettings", "Open settings")}
        variant="tonal"
        size="sm"
        color={tint.strong}
        onPress={push.openSystemSettings}
        accessibilityLabel={t("mobile.notifications.pushOpenSettingsA11y", "Open system settings to allow notifications")}
        style={{ minHeight: 44 }}
      />
    );
  } else if (push.permission === "unsupported") {
    trailing = null;
  } else {
    trailing = (
      <Switch
        value={push.enabled}
        onValueChange={(on) => void push.setEnabled(on)}
        accessibilityRole="switch"
        accessibilityLabel={t("mobile.notifications.pushTitle", "Push notifications")}
        accessibilityState={{ checked: push.enabled }}
        trackColor={{ false: colors.border, true: tint.strong }}
        thumbColor={colors.surface}
        ios_backgroundColor={colors.border}
      />
    );
  }

  return (
    <View>
      <ListRow title={t("mobile.notifications.pushTitle", "Push notifications")} subtitle={subtitle} icon="notifications-active" color={tint.color} trailing={trailing ?? <View />} />
      {push.error ? (
        <AppText variant="caption" style={{ color: colors.danger, paddingBottom: spacing.sm }} accessibilityLiveRegion="polite">
          {push.error}
        </AppText>
      ) : null}
    </View>
  );
}
