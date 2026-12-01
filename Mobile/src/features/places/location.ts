/**
 * Device location for the Places directory ("Near me", the map's blue dot and
 * "Use my current location" on the submit form).
 *
 * - Always explains *why* before the OS prompt, and only asks while the OS
 *   still allows asking (a hard "don't ask again" → "Open settings").
 * - The last fix is cached for the app session (memory only, never stored),
 *   so moving between screens doesn't re-locate. `clear()` forgets it.
 */
import { useCallback } from "react";
import { Linking, Platform } from "react-native";
import * as Location from "expo-location";
import { create } from "zustand";
import { getT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";

export interface LatLng {
  lat: number;
  lng: number;
}

export type LocateStatus = "idle" | "locating" | "denied" | "error";

interface LocationState {
  position: LatLng | null;
  /** Foreground permission is granted (drives the map's user dot). */
  granted: boolean;
  status: LocateStatus;
  /** Why the last attempt failed, in plain words (already in the app language). */
  message: string | null;
  /** false once the OS won't show the prompt again → only Settings can fix it. */
  canAskAgain: boolean;
}

const useLocationStore = create<LocationState>(() => ({ position: null, granted: false, status: "idle", message: null, canAskAgain: true }));

const round = (n: number) => Math.round(n * 1e5) / 1e5;

async function explain(): Promise<boolean> {
  const t = getT();
  return confirmAction({
    title: t("mobile.places.locationExplainTitle", "Find places near you? 📡"),
    message: t(
      "mobile.places.locationExplainMessage",
      "We use your location once, only on this device, to sort help places by distance. It isn't saved to your profile or shared with anyone.",
    ),
    confirmText: t("mobile.places.useMyLocation", "Use my location"),
    cancelText: t("mobile.places.notNow", "Not now"),
  });
}

const turnedOffMessage = () => getT()("mobile.places.locationTurnedOff", "Location is turned off for World We Care. You can allow it in Settings.");

/** Asks (explaining first) and returns true when foreground permission is granted. */
async function ensurePermission(): Promise<boolean> {
  const set = useLocationStore.setState;
  const t = getT();
  let current: Location.LocationPermissionResponse;
  try {
    current = await Location.getForegroundPermissionsAsync();
  } catch {
    set({ status: "error", message: t("mobile.places.locationUnavailable", "Location isn't available on this device.") });
    return false;
  }
  if (current.granted) {
    set({ granted: true, canAskAgain: true });
    return true;
  }
  if (!current.canAskAgain) {
    set({ granted: false, status: "denied", canAskAgain: false, message: turnedOffMessage() });
    return false;
  }
  if (!(await explain())) {
    set({ status: "idle", message: null });
    return false;
  }
  try {
    const asked = await Location.requestForegroundPermissionsAsync();
    if (asked.granted) {
      set({ granted: true, canAskAgain: true });
      return true;
    }
    set({
      granted: false,
      status: "denied",
      canAskAgain: asked.canAskAgain,
      message: asked.canAskAgain ? t("mobile.places.locationNotAllowed", "Location wasn't allowed. Search by town or region instead, or try again.") : turnedOffMessage(),
    });
  } catch {
    set({ status: "error", message: t("mobile.places.locationAskFailed", "Couldn't ask for your location.") });
  }
  return false;
}

/** A position fix: fresh if possible, else the last known one (native only). */
async function readPosition(): Promise<LatLng | null> {
  try {
    const fix = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 15_000)),
    ]);
    if (fix) return { lat: round(fix.coords.latitude), lng: round(fix.coords.longitude) };
  } catch {
    // fall through to the last known fix
  }
  if (Platform.OS === "web") return null;
  try {
    const last = await Location.getLastKnownPositionAsync({ maxAge: 30 * 60_000 });
    return last ? { lat: round(last.coords.latitude), lng: round(last.coords.longitude) } : null;
  } catch {
    return null;
  }
}

/**
 * Locate the device. Resolves the position, or null when the user said no or
 * no fix could be read (the store's `status`/`message` say which).
 * `fresh` skips the session cache.
 */
export async function locateDevice(fresh = false): Promise<LatLng | null> {
  const s = useLocationStore.getState();
  if (s.position && !fresh) return s.position;
  if (s.status === "locating") return null;
  if (!(await ensurePermission())) return null;
  useLocationStore.setState({ status: "locating", message: null });
  const position = await readPosition();
  if (!position) {
    useLocationStore.setState({ status: "error", message: getT()("mobile.places.locationNotFound", "Couldn't find your location. Check that location services are on, then try again.") });
    return null;
  }
  useLocationStore.setState({ position, status: "idle", message: null });
  return position;
}

/** The phone's Settings page for this app (native). The web has no such page. */
export function openLocationSettings() {
  if (Platform.OS === "web") return;
  void Linking.openSettings().catch(() => undefined);
}

export const canOpenSettings = Platform.OS !== "web";

/** Session-cached device location + controls. */
export function useDeviceLocation() {
  const position = useLocationStore((s) => s.position);
  const granted = useLocationStore((s) => s.granted);
  const status = useLocationStore((s) => s.status);
  const message = useLocationStore((s) => s.message);
  const canAskAgain = useLocationStore((s) => s.canAskAgain);
  const locate = useCallback((fresh?: boolean) => locateDevice(fresh), []);
  const clear = useCallback(() => useLocationStore.setState({ position: null, status: "idle", message: null }), []);
  const dismiss = useCallback(() => useLocationStore.setState({ status: "idle", message: null }), []);
  return { position, granted, status, message, canAskAgain, locating: status === "locating", locate, clear, dismiss };
}

/* ── reverse geocoding (submit form prefill) ───────────────── */

export interface ReverseAddress {
  addressLine: string;
  city: string;
  postcode: string;
  region: string;
  /** ISO 3166-1 alpha-2, upper case ("" when unknown). */
  countryCode: string;
}

const clean = (v: string | null | undefined) => (v ?? "").trim();

interface NominatimReverse {
  address?: {
    house_number?: string;
    road?: string;
    pedestrian?: string;
    city?: string;
    town?: string;
    village?: string;
    suburb?: string;
    postcode?: string;
    state?: string;
    county?: string;
    country_code?: string;
  };
}

/**
 * The address at a point. Native uses the OS geocoder; the web (where
 * expo-location has no geocoder) asks OpenStreetMap Nominatim, the same
 * service the server geocodes submissions with.
 */
export async function reverseGeocode(p: LatLng): Promise<ReverseAddress | null> {
  if (Platform.OS === "web") {
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&lat=${p.lat}&lon=${p.lng}`;
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok) return null;
      const a = ((await res.json()) as NominatimReverse).address;
      if (!a) return null;
      return {
        addressLine: [clean(a.house_number), clean(a.road ?? a.pedestrian)].filter(Boolean).join(" "),
        city: clean(a.city ?? a.town ?? a.village ?? a.suburb),
        postcode: clean(a.postcode),
        region: clean(a.state ?? a.county),
        countryCode: clean(a.country_code).toUpperCase(),
      };
    } catch {
      return null;
    }
  }
  try {
    const [a] = await Location.reverseGeocodeAsync({ latitude: p.lat, longitude: p.lng });
    if (!a) return null;
    const street = clean(a.street);
    const number = clean(a.streetNumber);
    return {
      addressLine: street ? [number, street].filter(Boolean).join(" ") : clean(a.name),
      city: clean(a.city ?? a.subregion ?? a.district),
      postcode: clean(a.postalCode),
      region: clean(a.region),
      countryCode: clean(a.isoCountryCode).toUpperCase(),
    };
  } catch {
    return null;
  }
}
