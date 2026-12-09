/**
 * Directory controls for location: the List | Map toggle, the "Near me" chip,
 * the radius chips and the "location is off" notice. Chips follow the designs
 * (glass when idle, Aurora when on); touch targets reach 44pt through hit slop.
 */
import { View } from "react-native";
import { useT } from "@/lib/i18n";
import { alpha, useTheme } from "@/theme";
import { AppText, Button, Chip, Icon, useCardLook } from "@/ui";
import { NEAR_RADII, type NearRadius } from "../hooks";

export type DirectoryView = "list" | "map";

/** List | Map. */
export function ViewToggle({ value, onChange }: { value: DirectoryView; onChange: (v: DirectoryView) => void }) {
  const { spacing } = useTheme();
  const t = useT();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={t("mobile.places.viewToggleA11y", "Show places as a list or on a map")} style={{ flexDirection: "row", gap: spacing.sm }}>
      <Chip label={t("mobile.places.viewList", "List")} active={value === "list"} onPress={() => onChange("list")} />
      <Chip label={t("mobile.places.viewMap", "Map")} active={value === "map"} onPress={() => onChange("map")} />
    </View>
  );
}

/** "Near me": tap to locate, tap again (while on) to stop using location. */
export function NearMeChip({ on, locating, km, onPress }: { on: boolean; locating: boolean; km: number; onPress: () => void }) {
  const t = useT();
  // The chip reads "Near me · 10 km" and announces its selected state.
  return (
    <Chip
      label={locating ? t("mobile.places.locating", "Locating…") : on ? t("mobile.places.nearMeOn", "Near me · {km} km", { km: t.number(km) }) : t("mobile.places.nearMe", "Near me")}
      active={on}
      onPress={onPress}
      disabled={locating}
    />
  );
}

/** 5 / 10 / 25 / 50 km. */
export function RadiusPills({ value, onChange }: { value: NearRadius; onChange: (km: NearRadius) => void }) {
  const { spacing } = useTheme();
  const t = useT();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }} accessibilityLabel={t("mobile.places.radiusA11y", "Search radius")}>
      <AppText variant="caption" tone="muted" style={{ marginRight: spacing.xxs }}>
        {t("mobile.places.within", "Within")}
      </AppText>
      {NEAR_RADII.map((km) => (
        <Chip key={km} label={t("mobile.places.distanceKm", "{n} km", { n: t.number(km) })} active={value === km} highlight onPress={() => onChange(km)} />
      ))}
    </View>
  );
}

/** Location was refused or couldn't be read: say so, offer Settings / retry. */
export function LocationNotice({ message, settings, onSettings, onRetry, onDismiss }: { message: string; settings: boolean; onSettings: () => void; onRetry: () => void; onDismiss: () => void }) {
  const { colors, spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  return (
    <View accessibilityRole="alert" style={{ ...card, gap: spacing.sm, padding: spacing.lg, borderColor: alpha(colors.warning, "55") }}>
      <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" }}>
        <Icon name="location-off" size={20} color={colors.warning} />
        <AppText variant="caption" style={{ flex: 1 }}>
          {message}
        </AppText>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {settings ? (
          <Button title={t("mobile.places.openSettings", "Open settings")} icon="settings" size="sm" onPress={onSettings} accessibilityLabel={t("mobile.places.openSettingsA11y", "Open settings to allow location")} />
        ) : (
          <Button title={t("mobile.places.tryAgain", "Try again")} icon="near-me" size="sm" onPress={onRetry} />
        )}
        <Button title={t("mobile.places.notNow", "Not now")} variant="secondary" size="sm" onPress={onDismiss} accessibilityLabel={t("mobile.places.dismissMessageA11y", "Dismiss this message")} />
      </View>
    </View>
  );
}
