/**
 * Dynamic additions on top of app.json (read from env at build time):
 *  - EXPO_PUBLIC_API_URL      the backend, e.g. "https://worldwecare.com".
 *  - EXPO_PUBLIC_APP_DOMAIN   e.g. "worldwecare.com" → iOS universal links +
 *                             Android app links, so emailed website links
 *                             (/verify, /reset-password, …) open the app.
 *  - EAS_PROJECT_ID           needed for Expo push tokens. Or put it in
 *                             app.json → expo.extra.eas.projectId.
 *  - GOOGLE_MAPS_API_KEY      Android map tiles (react-native-maps). Keep it
 *                             out of git: `eas env:create` with secret
 *                             visibility.
 *
 * The API URL and domain for store builds are in eas.json. Local development
 * reads .env.local, and unset values are simply skipped there.
 *
 * APP_VARIANT comes from the eas.json build profile. For "preview" and
 * "production" a missing value stops the build here, with a message, rather
 * than producing an app that quietly talks to localhost.
 */
import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * Website links the app opens. Mirrors APP_LINK_PAGES / APP_LINK_SECTIONS in
 * worldwecare.com/src/lib/app-links.ts (the iOS side) — keep them in step.
 * /donate and /settings/* stay on the website on purpose.
 */
/** Matched exactly (plus any ?query). */
const APP_LINK_PAGES = ["/verify", "/verify-email-change", "/reset-password", "/saved", "/journal", "/search", "/settings", "/profile", "/blocked", "/members", "/notifications", "/progress", "/submissions"];
/** The page itself and everything under it. */
const APP_LINK_SECTIONS = ["/post", "/u", "/events", "/articles", "/places", "/chatrooms", "/messages", "/live", "/campaigns", "/petitions", "/gratitude", "/library", "/town-heroes"];

/**
 * Android <data> entries. Exact `path` and `pathPattern` "/u/.*", never
 * `pathPrefix`: a prefix of "/u" would also catch /unsubscribe. Android
 * combines every scheme, host and path in one filter, so each is listed once.
 */
function appLinkData(domain: string) {
  return [
    { scheme: "https", host: domain },
    { scheme: "https", host: `www.${domain}` },
    ...[...APP_LINK_PAGES, ...APP_LINK_SECTIONS].map((path) => ({ path })),
    ...APP_LINK_SECTIONS.map((p) => ({ pathPattern: `${p}/.*` })),
  ];
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const base = config as ExpoConfig;
  const apiUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  const domain = process.env.EXPO_PUBLIC_APP_DOMAIN?.trim();
  const projectId = process.env.EAS_PROJECT_ID?.trim() || (base.extra?.eas as { projectId?: string } | undefined)?.projectId;
  const mapsKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
  const variant = process.env.APP_VARIANT;
  const release = variant === "preview" || variant === "production";

  if (release) {
    const missing = [
      !apiUrl?.startsWith("https://") && "EXPO_PUBLIC_API_URL (an https:// address)",
      !domain && "EXPO_PUBLIC_APP_DOMAIN",
      !projectId && "EAS_PROJECT_ID (run `eas init`, then put the id in app.json → expo.extra.eas.projectId)",
    ].filter(Boolean);
    if (missing.length) {
      throw new Error(`A ${variant} build needs: ${missing.join("; ")}. See eas.json and Mobile/README.md.`);
    }
    if (!mapsKey) {
      console.warn(`[app.config] GOOGLE_MAPS_API_KEY is not set: Android shows "Open in Maps" instead of a map.`);
    }
  }

  return {
    ...base,
    ios: {
      ...base.ios,
      ...(domain ? { associatedDomains: [`applinks:${domain}`, `applinks:www.${domain}`] } : {}),
      // Store builds talk to https only. Development keeps Expo's default,
      // which allows http to a computer on the local network.
      ...(release ? { infoPlist: { ...base.ios?.infoPlist, NSAppTransportSecurity: { NSAllowsArbitraryLoads: false } } } : {}),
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
                data: appLinkData(domain),
                category: ["BROWSABLE", "DEFAULT"],
              },
            ],
          }
        : {}),
    },
    extra: { ...base.extra, ...(projectId ? { eas: { ...(base.extra?.eas as object | undefined), projectId } } : {}) },
    // Over-the-air updates (`eas update`): JavaScript fixes reach installed
    // apps without a store review. An update only goes to builds with the
    // same app version, so raise "version" in app.json whenever native code
    // changes (a new native package, a permission, an SDK upgrade).
    runtimeVersion: { policy: "appVersion" },
    ...(projectId ? { updates: { ...base.updates, url: `https://u.expo.dev/${projectId}` } } : {}),
  };
};
