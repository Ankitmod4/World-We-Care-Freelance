/**
 * Dynamic additions on top of app.json (read from env at build time):
 *  - EXPO_PUBLIC_APP_DOMAIN   e.g. "worldwecare.com" → iOS universal links +
 *                             Android app links, so emailed website links
 *                             (/verify, /reset-password, …) open the app.
 *  - EAS_PROJECT_ID           needed for Expo push tokens.
 *  - GOOGLE_MAPS_API_KEY      Android map tiles (react-native-maps).
 * Unset values are simply skipped, so local dev keeps working.
 */
import type { ConfigContext, ExpoConfig } from "expo/config";

export default ({ config }: ConfigContext): ExpoConfig => {
  const domain = process.env.EXPO_PUBLIC_APP_DOMAIN?.trim();
  const projectId = process.env.EAS_PROJECT_ID?.trim();
  const mapsKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
  const base = config as ExpoConfig;

  return {
    ...base,
    ios: {
      ...base.ios,
      ...(domain ? { associatedDomains: [`applinks:${domain}`, `applinks:www.${domain}`] } : {}),
    },
    android: {
      ...base.android,
      ...(mapsKey ? { config: { ...base.android?.config, googleMaps: { apiKey: mapsKey } } } : {}),
      ...(domain
        ? {
            intentFilters: [
              {
                action: "VIEW",
                autoVerify: true,
                data: ["/verify", "/verify-email-change", "/reset-password", "/post", "/events", "/articles", "/places", "/chatrooms", "/messages", "/live", "/u"].flatMap((pathPrefix) => [
                  { scheme: "https", host: domain, pathPrefix },
                  { scheme: "https", host: `www.${domain}`, pathPrefix },
                ]),
                category: ["BROWSABLE", "DEFAULT"],
              },
            ],
          }
        : {}),
    },
    extra: { ...base.extra, ...(projectId ? { eas: { projectId } } : {}) },
  };
};
