/**
 * Props shared by PlacesMap.tsx (native, react-native-maps) and
 * PlacesMap.web.tsx (OpenStreetMap embed). Lives in its own file so the web
 * variant never imports the native one (and with it react-native-maps).
 */
import type { PlacesMoney as PM } from "@/types/api-types";
import type { LatLng } from "../location";
import type { PlaceTypeMeta } from "./PlaceCard";

export interface PlacesMapProps {
  /** The current results; places without coordinates are skipped. */
  places: readonly PM.PlaceCard[];
  metaFor: (type: PM.PlaceType) => PlaceTypeMeta;
  /** "Near me" centre: included when fitting, drawn as the user dot when allowed. */
  user: LatLng | null;
  /** Foreground location permission is granted (native blue dot). */
  showUserDot: boolean;
  /** Show distances on the bottom card (only meaningful with a "near me" search). */
  showDistance: boolean;
  height: number;
  onOpen: (place: PM.PlaceCard) => void;
}

export interface PlaceMiniMapProps {
  latitude: number;
  longitude: number;
  name: string;
  /** Pin colour, "#RRGGBB" (the place type's colour). */
  color: string;
  height?: number;
  /** Tapping the map (native): show the place in the maps app. */
  onPress: () => void;
}
