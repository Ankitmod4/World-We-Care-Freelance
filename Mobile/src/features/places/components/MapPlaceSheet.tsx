/**
 * Map pieces shared by the native and web maps (no react-native-maps here):
 * the bottom card for a tapped pin, the round 44pt overlay button and the
 * "can't draw a map" fallback.
 */
import { Pressable, View } from "react-native";
import { useT } from "@/lib/i18n";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Button, Icon, type IconName } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";
import { canLocate, distanceText, isMappable, openDirections, openResultsMap } from "../format";
import type { PlaceTypeMeta } from "./PlaceCard";

/** 44pt round button floating over a map. */
export function MapRoundButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  const a = useArea("places");
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        transform: [{ scale: pressed ? 0.92 : 1 }],
      })}
    >
      <Icon name={icon} size={22} color={a.text} />
    </Pressable>
  );
}

export interface MapPlaceSheetProps {
  place: PM.PlaceCard;
  meta: PlaceTypeMeta;
  showDistance: boolean;
  onOpen: () => void;
  onClose: () => void;
}

/** The card that slides over the bottom of the map for the tapped pin. */
export function MapPlaceSheet({ place: p, meta, showDistance, onOpen, onClose }: MapPlaceSheetProps) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("places");
  const t = useT();
  const dist = showDistance ? distanceText(p.distanceKm) : null;
  const where = [meta.label, p.city, dist ? t("mobile.places.distanceAway", "{distance} away", { distance: dist }) : null].filter((x): x is string => !!x).join(" · ");
  return (
    <View
      accessibilityLabel={`${p.name}, ${where}`}
      style={{
        gap: spacing.sm,
        padding: spacing.md,
        borderRadius: radius.xl - 2,
        borderWidth: 1,
        borderColor: alpha(meta.color, "55"),
        backgroundColor: colors.surface,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: alpha(meta.color, "26") }}>
          <AppText style={{ fontSize: 20, lineHeight: 24 }} accessibilityElementsHidden importantForAccessibility="no">
            {meta.emoji}
          </AppText>
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="cardTitle" numberOfLines={1}>
            {p.name}
          </AppText>
          <AppText variant="caption" tone="muted" numberOfLines={1}>
            {where}
          </AppText>
        </View>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.places.closePlaceCard", "Close this place card")}
          hitSlop={4}
          style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? colors.surfaceHover : "transparent" })}
        >
          <Icon name="close" size={20} color={colors.textMuted} />
        </Pressable>
      </View>
      {p.summary ? (
        <AppText variant="caption" numberOfLines={2}>
          {p.summary}
        </AppText>
      ) : null}
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <Button
          title={t("mobile.places.viewDetails", "View details")}
          icon="chevron-right"
          color={a.strong}
          onPress={onOpen}
          style={{ flex: 1 }}
          accessibilityLabel={t("mobile.places.openDetailsFor", "Open details for {name}", { name: p.name })}
        />
        {canLocate(p) ? (
          <Button
            title={t("mobile.places.directions", "Directions")}
            icon="directions"
            variant="tonal"
            color={a.color}
            textColor={a.text}
            onPress={() => void openDirections(p)}
            accessibilityLabel={t("mobile.places.directionsTo", "Directions to {name}", { name: p.name })}
          />
        ) : null}
      </View>
    </View>
  );
}

/** Shown where a map can't be drawn (e.g. an Android build without a Maps key). */
export function MapFallback({ places, height, message }: { places: readonly PM.PlaceCard[]; height: number; message: string }) {
  const { spacing, radius } = useTheme();
  const a = useArea("places");
  const t = useT();
  const pins = places.filter(isMappable);
  return (
    <View
      style={{
        minHeight: Math.min(height, 280),
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.md,
        padding: spacing.xl,
        borderRadius: radius.xl - 2,
        borderWidth: 1,
        borderColor: alpha(a.color, "40"),
        backgroundColor: alpha(a.color, "0A"),
      }}
    >
      <AppText style={{ fontSize: 40, lineHeight: 48 }} accessibilityElementsHidden importantForAccessibility="no">
        🗺️
      </AppText>
      <AppText variant="cardTitle" align="center">
        {pins.length
          ? t.plural("mobile.places.pinCount", pins.length, { one: "{count} place with a map pin", other: "{count} places with a map pin" })
          : t("mobile.places.noPinsTitle", "No map pins here yet")}
      </AppText>
      <AppText variant="caption" tone="muted" align="center">
        {message}
      </AppText>
      {pins.length ? (
        <Button
          title={t("mobile.places.openInMaps", "Open in Maps")}
          icon="map"
          color={a.strong}
          onPress={() => openResultsMap(pins)}
          accessibilityLabel={t("mobile.places.openResultsInMapsA11y", "Open these results in your maps app")}
        />
      ) : null}
    </View>
  );
}
