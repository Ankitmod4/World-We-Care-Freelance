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
 * The two lists below mirror APP_LINK_PAGES / APP_LINK_SECTIONS in
 * `Mobile/app.config.ts` (the Android side) — keep them in step. Every
 * path here must have a screen in the app (`Mobile/src/lib/utils/web-path.ts`).
 * /donate and /settings/* stay on the website on purpose.
 */

export const APP_BUNDLE_ID = "com.worldwecare.app";

/** Pages the app opens, matched exactly (plus any ?query). */
export const APP_LINK_PAGES = [
  "/verify",
  "/verify-email-change",
  "/reset-password",
  "/saved",
  "/journal",
  "/search",
  "/settings",
  "/profile",
  "/blocked",
  "/members",
  "/notifications",
  "/progress",
  "/submissions",
] as const;

/** Sections the app opens: the page itself and everything under it. */
export const APP_LINK_SECTIONS = [
  "/post",
  "/u",
  "/events",
  "/articles",
  "/places",
  "/chatrooms",
  "/messages",
  "/live",
  "/campaigns",
  "/petitions",
  "/gratitude",
  "/library",
  "/town-heroes",
] as const;

/** iOS 13+ `components`. A trailing "/*" never matches "/u" + "nsubscribe". */
export function appLinkComponents(): { "/": string; comment: string }[] {
  return [
    ...APP_LINK_PAGES.map((p) => ({ "/": p, comment: `exact ${p}` })),
    ...APP_LINK_SECTIONS.flatMap((p) => [
      { "/": p, comment: `exact ${p}` },
      { "/": `${p}/*`, comment: `under ${p}` },
    ]),
  ];
}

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
          components: appLinkComponents(),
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
