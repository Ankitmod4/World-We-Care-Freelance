/**
 * The optional "approximate location" on a help request or incident report.
 * Explains first, asks for foreground permission once, reads one fix and
 * rounds it to 2 decimals (about 1 km), the same as the server does, so the
 * exact spot never leaves the phone. Nothing is cached or stored.
 */
import { Linking, Platform } from "react-native";
import * as Location from "expo-location";
import { getT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";

export type ApproxLocation = { ok: true; lat: number; lng: number } | { ok: false; message: string | null; settings?: boolean };

/** 2 decimals ≈ 1.1 km: what the server keeps. */
const roundKm = (n: number) => Math.round(n * 100) / 100;

async function permission(purpose: "share" | "nearby" = "share"): Promise<ApproxLocation | null> {
  const t = getT();
  let current: Location.LocationPermissionResponse;
  try {
    current = await Location.getForegroundPermissionsAsync();
  } catch {
    return { ok: false, message: t("mobile.cavalry.req.locationUnavailable", "Location isn't available on this device.") };
  }
  if (current.granted) return null;
  if (!current.canAskAgain) {
    return { ok: false, settings: true, message: t("mobile.cavalry.req.locationTurnedOff", "Location is turned off for World We Care. You can allow it in Settings, or type the town instead.") };
  }
  const go = await confirmAction({
    title:
      purpose === "nearby"
        ? t("mobile.cavalry.req.nearExplainTitle", "Show requests near you?")
        : t("mobile.cavalry.req.locationExplainTitle", "Add your approximate location?"),
    message:
      purpose === "nearby"
        ? t(
            "mobile.cavalry.req.nearExplainMessage",
            "We read your location once, only to sort this list by distance. It isn't saved or shown to anyone.",
          )
        : t(
            "mobile.cavalry.req.locationExplainMessage",
            "We read your location once and round it to about 1 km before it is shared, so helpers know roughly where you are. Your exact spot is never sent.",
          ),
    confirmText: t("mobile.cavalry.req.locationUse", "Use my location"),
    cancelText: t("mobile.cavalry.req.notNow", "Not now"),
  });
  if (!go) return { ok: false, message: null };
  try {
    const asked = await Location.requestForegroundPermissionsAsync();
    if (asked.granted) return null;
    return {
      ok: false,
      settings: !asked.canAskAgain,
      message: t("mobile.cavalry.req.locationNotAllowed", "Location wasn't allowed. You can type the town instead."),
    };
  } catch {
    return { ok: false, message: t("mobile.cavalry.req.locationAskFailed", "Couldn't ask for your location.") };
  }
}

/** One rounded fix, or why there isn't one (`message` null = the member said "Not now"). */
export async function approximateLocation(purpose: "share" | "nearby" = "share"): Promise<ApproxLocation> {
  const refused = await permission(purpose);
  if (refused) return refused;
  try {
    const fix = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 15_000)),
    ]);
    const last = fix ?? (Platform.OS === "web" ? null : await Location.getLastKnownPositionAsync({ maxAge: 30 * 60_000 }).catch(() => null));
    if (last) return { ok: true, lat: roundKm(last.coords.latitude), lng: roundKm(last.coords.longitude) };
  } catch {
    // fall through
  }
  return { ok: false, message: getT()("mobile.cavalry.req.locationNotFound", "Couldn't find your location. Check that location services are on, then try again.") };
}

/** The phone's Settings page for this app (native only). */
export function openAppSettings() {
  if (Platform.OS === "web") return;
  void Linking.openSettings().catch(() => undefined);
}
