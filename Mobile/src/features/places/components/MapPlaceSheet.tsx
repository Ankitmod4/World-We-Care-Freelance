/**
 * Map pieces shared by the native and web maps (no react-native-maps here):
 * the bottom card for a tapped pin, the round 44pt overlay button and the
 * "can't draw a map" fallback.
 */
import { Pressable, View } from "react-native";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Emoji, Icon, IconTile, useCardLook, type IconName } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";
import { canLocate, distanceText, isMappable, openDirections, openResultsMap } from "../format";
import type { PlaceTypeMeta } from "./PlaceCard";

/** 44pt round button floating over a map. */
export function MapRoundButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { colors, gold } = useTheme();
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
      <Icon name={icon} size={22} color={gold} />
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
  const { colors, spacing, radius, scheme } = useTheme();
  const t = useT();
  const dist = showDistance ? distanceText(p.distanceKm) : null;
  const where = [meta.label, p.city, dist ? t("mobile.places.distanceAway", "{distance} away", { distance: dist }) : null].filter((x): x is string => !!x).join(" · ");
  const dark = scheme === "dark";
  return (
    <View
      accessibilityLabel={`${p.name}, ${where}`}
      style={{
        gap: spacing.sm,
        padding: spacing.md,
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: dark ? "rgba(255,255,255,0.1)" : colors.border,
        backgroundColor: dark ? "rgba(24,20,48,0.96)" : colors.surface,
        boxShadow: "0 10px 30px -12px rgba(0,0,0,0.45)",
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <IconTile icon="place" size={42} />
        <View style={{ flex: 1 }}>
          <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700", color: colors.text }}>{p.name}</AppText>
          <AppText variant="caption" tone="muted">
            {where}
          </AppText>
        </View>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.places.closePlaceCard", "Close this place card")}
          hitSlop={4}
          style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
        >
          <Icon name="close" size={20} color={colors.textMuted} />
        </Pressable>
      </View>
      {p.summary ? (
        <AppText variant="caption" tone="muted">
          {p.summary}
        </AppText>
      ) : null}
      <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
        <View style={{ flexGrow: 1, flexBasis: 120 }}>
          <Button title={t("mobile.places.viewDetails", "View details")} size="sm" onPress={onOpen} accessibilityLabel={t("mobile.places.openDetailsFor", "Open details for {name}", { name: p.name })} />
        </View>
        {canLocate(p) ? (
          <View style={{ flexGrow: 1, flexBasis: 120 }}>
            <Button
              title={t("mobile.places.directions", "Directions")}
              icon="place"
              variant="secondary"
              size="sm"
              onPress={() => void openDirections(p)}
              accessibilityLabel={t("mobile.places.directionsTo", "Directions to {name}", { name: p.name })}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Shown where a map can't be drawn (e.g. an Android build without a Maps key). */
export function MapFallback({ places, height, message }: { places: readonly PM.PlaceCard[]; height: number; message: string }) {
  const { spacing, gold } = useTheme();
  const card = useCardLook();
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
        ...card,
      }}
    >
      <Emoji size="xl" color={gold}>
        🗺️
      </Emoji>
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
          onPress={() => openResultsMap(pins)}
          accessibilityLabel={t("mobile.places.openResultsInMapsA11y", "Open these results in your maps app")}
        />
      ) : null}
    </View>
  );
}
