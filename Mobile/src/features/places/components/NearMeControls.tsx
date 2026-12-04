/**
 * Directory controls for location: the List | Map toggle, the "Near me" chip,
 * the radius pills and the "location is off" notice. All targets are 44pt.
 */
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { useT } from "@/lib/i18n";
import { alpha, useArea, useTheme, useTintedFill } from "@/theme";
import { AppText, Button, Icon, type IconName } from "@/ui";
import { NEAR_RADII, type NearRadius } from "../hooks";

export type DirectoryView = "list" | "map";

function Pill({ label, icon, active, onPress, accessibilityLabel, children, flex }: { label: string; icon?: IconName; active: boolean; onPress: () => void; accessibilityLabel: string; children?: ReactNode; flex?: boolean }) {
  const { colors, spacing, radius } = useTheme();
  const tinted = useTintedFill();
  const a = useArea("places");
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => ({
        flex: flex ? 1 : undefined,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.xs,
        minHeight: 44,
        minWidth: 44,
        paddingHorizontal: spacing.md,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: active ? a.strong : alpha(a.color, "55"),
        backgroundColor: active ? a.strong : tinted(a.color, "12"),
        transform: [{ scale: pressed ? 0.97 : 1 }],
      })}
    >
      {children}
      {icon ? <Icon name={icon} size={18} color={active ? colors.onHero : a.text} /> : null}
      <AppText variant="chip" style={{ color: active ? colors.onHero : a.text }}>{label}</AppText>
    </Pressable>
  );
}

/** List | Map. */
export function ViewToggle({ value, onChange }: { value: DirectoryView; onChange: (v: DirectoryView) => void }) {
  const { spacing } = useTheme();
  const t = useT();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={t("mobile.places.viewToggleA11y", "Show places as a list or on a map")} style={{ flexDirection: "row", gap: spacing.xs }}>
      <Pill label={t("mobile.places.viewList", "List")} icon="view-list" active={value === "list"} onPress={() => onChange("list")} accessibilityLabel={t("mobile.places.viewListA11y", "Show as a list")} flex />
      <Pill label={t("mobile.places.viewMap", "Map")} icon="map" active={value === "map"} onPress={() => onChange("map")} accessibilityLabel={t("mobile.places.viewMapA11y", "Show on a map")} flex />
    </View>
  );
}

/** "Near me": tap to locate, tap again (while on) to stop using location. */
export function NearMeChip({ on, locating, km, onPress }: { on: boolean; locating: boolean; km: number; onPress: () => void }) {
  const { colors } = useTheme();
  const a = useArea("places");
  const t = useT();
  return (
    <Pill
      label={locating ? t("mobile.places.locating", "Locating…") : on ? t("mobile.places.nearMeOn", "Near me · {km} km", { km: t.number(km) }) : t("mobile.places.nearMe", "Near me")}
      icon={locating ? undefined : on ? "close" : "near-me"}
      active={on}
      onPress={onPress}
      accessibilityLabel={
        on
          ? t("mobile.places.nearMeOnA11y", "Near me is on, within {km} kilometres. Tap to stop using your location", { km: t.number(km) })
          : locating
            ? t("mobile.places.findingLocation", "Finding your location")
            : t("mobile.places.nearMeA11y", "Show places near me")
      }
    >
      {locating ? <ActivityIndicator size="small" color={on ? colors.onHero : a.text} /> : null}
    </Pill>
  );
}

/** 5 / 10 / 25 / 50 km. */
export function RadiusPills({ value, onChange }: { value: NearRadius; onChange: (km: NearRadius) => void }) {
  const { spacing } = useTheme();
  const t = useT();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, flexWrap: "wrap" }} accessibilityLabel={t("mobile.places.radiusA11y", "Search radius")}>
      <AppText variant="caption" tone="muted" style={{ marginRight: spacing.xxs }}>
        {t("mobile.places.within", "Within")}
      </AppText>
      {NEAR_RADII.map((km) => (
        <Pill
          key={km}
          label={t("mobile.places.distanceKm", "{n} km", { n: t.number(km) })}
          active={value === km}
          onPress={() => onChange(km)}
          accessibilityLabel={t("mobile.places.withinKmA11y", "Within {km} kilometres", { km: t.number(km) })}
        />
      ))}
    </View>
  );
}

/** Location was refused or couldn't be read: say so, offer Settings / retry. */
export function LocationNotice({ message, settings, onSettings, onRetry, onDismiss }: { message: string; settings: boolean; onSettings: () => void; onRetry: () => void; onDismiss: () => void }) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("places");
  const t = useT();
  return (
    <View accessibilityRole="alert" style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: alpha(colors.warning, "66"), backgroundColor: colors.warningSoft }}>
      <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" }}>
        <Icon name="location-off" size={20} color={colors.warning} />
        <AppText variant="caption" style={{ flex: 1 }}>
          {message}
        </AppText>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {settings ? (
          <Button
            title={t("mobile.places.openSettings", "Open settings")}
            icon="settings"
            color={a.strong}
            onPress={onSettings}
            accessibilityLabel={t("mobile.places.openSettingsA11y", "Open settings to allow location")}
          />
        ) : (
          <Button title={t("mobile.places.tryAgain", "Try again")} icon="near-me" color={a.strong} onPress={onRetry} />
        )}
        <Button title={t("mobile.places.notNow", "Not now")} variant="ghost" color={colors.textMuted} onPress={onDismiss} accessibilityLabel={t("mobile.places.dismissMessageA11y", "Dismiss this message")} />
      </View>
    </View>
  );
}
