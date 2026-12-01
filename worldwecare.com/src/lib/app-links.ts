/**
 * Universal links (iOS) / App Links (Android) verification data.
 *
 * Served from `/.well-known/apple-app-site-association` and
 * `/.well-known/assetlinks.json` by route handlers, built from env so
 * no team id or signing fingerprint is committed:
 *
 *   APPLE_TEAM_ID        — 10-char Apple Developer Team ID
 *   ANDROID_CERT_SHA256  — comma-separated SHA-256 signing-cert
 *                          fingerprints (upload key AND Play app-signing key)
 *
 * The path list mirrors the Android intent filters in
 * `Mobile/app.config.ts` — keep the two in step. Every path here must
 * have a screen in the app (`Mobile/src/lib/utils/web-path.ts`).
 */

export const APP_BUNDLE_ID = "com.worldwecare.app";

/** Path prefixes the app opens. Exact match plus everything below it. */
export const APP_LINK_PREFIXES = [
  "/verify",
  "/verify-email-change",
  "/reset-password",
  "/post",
  "/events",
  "/articles",
  "/places",
  "/chatrooms",
  "/messages",
  "/live",
  "/u",
] as const;

export function appleAppSiteAssociation(): object | null {
  const team = process.env.APPLE_TEAM_ID?.trim();
  if (!team) return null;
  const appID = `${team}.${APP_BUNDLE_ID}`;
  return {
    applinks: {
      // iOS 13+ format. Query strings (e.g. ?token=) match by default.
      details: [
        {
          appIDs: [appID],
          components: APP_LINK_PREFIXES.flatMap((p) => [
            { "/": p, comment: `exact ${p}` },
            { "/": `${p}/*`, comment: `under ${p}` },
          ]),
        },
      ],
    },
    webcredentials: { apps: [appID] },
  };
}

export function androidAssetLinks(): object[] | null {
  const prints = (process.env.ANDROID_CERT_SHA256 ?? "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  if (!prints.length) return null;
  return [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: APP_BUNDLE_ID,
        sha256_cert_fingerprints: prints,
      },
    },
  ];
}
