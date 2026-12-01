/** Web place-page map: an OpenStreetMap embed with a marker (no react-native-maps). */
import { View } from "react-native";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { boundsOf, osmEmbedUrl } from "../format";
import type { PlaceMiniMapProps } from "./PlacesMap.types";

export type { PlaceMiniMapProps } from "./PlacesMap.types";

export function PlaceMiniMap({ latitude, longitude, name, height = 180 }: PlaceMiniMapProps) {
  const { colors, radius } = useTheme();
  const t = useT();
  const point = { lat: latitude, lng: longitude };
  const b = boundsOf([point], 0.008);
  if (!b) return null;
  return (
    <View style={{ height, borderRadius: radius.lg, overflow: "hidden", borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted }}>
      <iframe src={osmEmbedUrl(b, point)} title={t("mobile.places.miniMapTitle", "Map showing where {name} is", { name })} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" style={{ width: "100%", height: "100%", border: 0 }} />
    </View>
  );
}
