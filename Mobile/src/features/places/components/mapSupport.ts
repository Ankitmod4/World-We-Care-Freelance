/**
 * Can this native build draw a react-native-maps MapView?
 * iOS uses Apple Maps (no key). Android uses Google Maps, which needs an API
 * key baked in at build time (app.config.ts → GOOGLE_MAPS_API_KEY) — without
 * one the SDK can't load tiles, so we show the "Open in Maps" fallback instead.
 * Expo Go ships its own key.
 */
import { Platform } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";

export function nativeMapsAvailable(): boolean {
  if (Platform.OS !== "android") return Platform.OS === "ios";
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return true;
  const key = Constants.expoConfig?.android?.config?.googleMaps?.apiKey;
  return typeof key === "string" && key.trim().length > 0;
}
