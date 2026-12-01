/**
 * Small static map for the place page (native). Lite mode on Android (a
 * bitmap, no gestures); iOS draws a non-interactive MapView. Tapping it opens
 * the place in the phone's maps app. The web uses PlaceMiniMap.web.tsx.
 */
import { Pressable, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { nativeMapsAvailable } from "./mapSupport";
import type { PlaceMiniMapProps } from "./PlacesMap.types";

export type { PlaceMiniMapProps } from "./PlacesMap.types";

export function PlaceMiniMap({ latitude, longitude, name, color, height = 180, onPress }: PlaceMiniMapProps) {
  const { colors, radius } = useTheme();
  const t = useT();
  // Without a map SDK the address card and its buttons carry on alone.
  if (!nativeMapsAvailable()) return null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.places.miniMapA11y", "Map showing where {name} is. Opens in your maps app", { name })}
      style={({ pressed }) => ({ height, borderRadius: radius.lg, overflow: "hidden", borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted, opacity: pressed ? 0.9 : 1 })}
    >
      <View pointerEvents="none" style={{ flex: 1 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <MapView
          style={{ flex: 1 }}
          liteMode
          initialRegion={{ latitude, longitude, latitudeDelta: 0.008, longitudeDelta: 0.008 }}
          scrollEnabled={false}
          zoomEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          toolbarEnabled={false}
          showsPointsOfInterests={false}
        >
          <Marker coordinate={{ latitude, longitude }} pinColor={color} tracksViewChanges={false} />
        </MapView>
      </View>
    </Pressable>
  );
}
