/**
 * Native directory map (react-native-maps: Apple Maps on iOS, Google Maps on
 * Android). One pin per place with coordinates, coloured by place type; tap a
 * pin → bottom card → place detail. Fits the results (and the "near me"
 * centre) whenever they change.
 *
 * The web gets PlacesMap.web.tsx instead — Metro picks it by extension, so
 * react-native-maps never reaches the web bundle.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import MapView, { Marker, type MapPressEvent } from "react-native-maps";
import { useT } from "@/lib/i18n";
import { alpha, useTheme } from "@/theme";
import { AppText } from "@/ui";
import { boundsOf, isMappable, regionOf } from "../format";
import { MapFallback, MapPlaceSheet, MapRoundButton } from "./MapPlaceSheet";
import { nativeMapsAvailable } from "./mapSupport";
import type { PlacesMapProps } from "./PlacesMap.types";

export type { PlacesMapProps } from "./PlacesMap.types";

const WORLD = { latitude: 20, longitude: 0, latitudeDelta: 100, longitudeDelta: 100 };

export function PlacesMap(props: PlacesMapProps) {
  const t = useT();
  if (!nativeMapsAvailable()) {
    return (
      <MapFallback
        places={props.places}
        height={props.height}
        message={t("mobile.places.mapUnavailable", "This version of the app can't draw maps yet. Open the results in your maps app instead.")}
      />
    );
  }
  return <NativePlacesMap {...props} />;
}

function NativePlacesMap({ places, metaFor, user, showUserDot, showDistance, height, onOpen }: PlacesMapProps) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const ref = useRef<MapView>(null);
  const [ready, setReady] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const pins = useMemo(() => places.filter(isMappable), [places]);
  const selected = pins.find((p) => p.id === selectedId) ?? null;
  const points = useMemo(() => [...pins.map((p) => ({ lat: p.latitude, lng: p.longitude })), ...(user ? [user] : [])], [pins, user]);
  // Only the first frame matters; later changes animate via fit().
  const [initial] = useState(() => {
    const b = boundsOf(points, 0.02);
    return b ? regionOf(b) : WORLD;
  });

  const fit = () => {
    const map = ref.current;
    if (!map || !points.length) return;
    if (points.length === 1) {
      const b = boundsOf(points, 0.02);
      if (b) map.animateToRegion(regionOf(b), 300);
      return;
    }
    map.fitToCoordinates(
      points.map((p) => ({ latitude: p.lat, longitude: p.lng })),
      { edgePadding: { top: 72, right: 48, bottom: selected ? 220 : 72, left: 48 }, animated: true },
    );
  };

  // Refit when the result set (or the centre) changes.
  const fitKey = points.map((p) => `${p.lat},${p.lng}`).join("|");
  useEffect(() => {
    if (ready) fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, fitKey]);

  // A pin that left the results closes its card.
  useEffect(() => {
    if (selectedId && !pins.some((p) => p.id === selectedId)) setSelectedId(null);
  }, [pins, selectedId]);

  const onMapPress = (e: MapPressEvent) => {
    // Android also reports marker taps here.
    if (e.nativeEvent.action !== "marker-press") setSelectedId(null);
  };

  return (
    <View style={{ height, borderRadius: radius.card, overflow: "hidden", borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted }}>
      <MapView
        ref={ref}
        style={{ flex: 1 }}
        initialRegion={initial}
        onMapReady={() => setReady(true)}
        onPress={onMapPress}
        showsUserLocation={showUserDot}
        showsMyLocationButton={false}
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        accessibilityLabel={t.plural("mobile.places.mapA11y", pins.length, {
          one: "Map of {count} place. Switch to the list for a screen-reader friendly view.",
          other: "Map of {count} places. Switch to the list for a screen-reader friendly view.",
        })}
      >
        {pins.map((p) => {
          const meta = metaFor(p.type);
          return (
            <Marker
              // The colour is in the key: with tracksViewChanges off, a pin
              // whose colour arrives with /api/public/place-types is redrawn
              // rather than left in the built-in one.
              key={`${p.id}:${meta.color}`}
              identifier={p.id}
              coordinate={{ latitude: p.latitude, longitude: p.longitude }}
              // The type's colour (the same as the website's map and the type
              // tiles). Mid-tone, so it reads on light and dark map tiles alike.
              pinColor={meta.color}
              tracksViewChanges={false}
              accessibilityLabel={`${p.name}, ${meta.label}`}
              onPress={() => setSelectedId(p.id)}
            />
          );
        })}
      </MapView>

      <View style={{ position: "absolute", top: spacing.sm, right: spacing.sm, gap: spacing.sm }}>
        {points.length ? <MapRoundButton icon="zoom-out-map" label={t("mobile.places.showAllOnMapA11y", "Show all results on the map")} onPress={fit} /> : null}
      </View>

      {!pins.length ? (
        <View style={{ position: "absolute", top: spacing.sm, left: spacing.sm, right: 44 + spacing.md, padding: spacing.sm, borderRadius: radius.lg, backgroundColor: alpha(colors.surface, "EE") }}>
          <AppText variant="caption">{t("mobile.places.noPinsHint", "None of these places has a map pin yet. Try the list, or widen your search.")}</AppText>
        </View>
      ) : null}

      {selected ? (
        <View style={{ position: "absolute", left: spacing.sm, right: spacing.sm, bottom: spacing.sm }}>
          <MapPlaceSheet place={selected} meta={metaFor(selected.type)} showDistance={showDistance} onOpen={() => onOpen(selected)} onClose={() => setSelectedId(null)} />
        </View>
      ) : null}
    </View>
  );
}
