# World We Care: mobile app

React Native app for iOS and Android, built with **Expo SDK 58** and **Expo Router**. It talks to the existing Next.js backend in [`../worldwecare.com`](../worldwecare.com).

The full feature spec (every screen, endpoint, field and rule) is in [`../worldwecare.com/docs/FEATURES.md`](../worldwecare.com/docs/FEATURES.md) and `docs/features/*.md`. Build features from those files.

## Getting started

```bash
cd Mobile
npm install
cp .env.example .env.local      # set EXPO_PUBLIC_API_URL to your backend
npx expo start                  # press a (Android) or i (iOS)
```

- On a real phone, `EXPO_PUBLIC_API_URL` must be your computer's LAN IP (e.g. `http://192.168.1.10:3000`), not `localhost`.
- Checks: `npm run typecheck`, then `npm run doctor`.
- Builds: `npx eas-cli@latest build --profile development|preview|production|production-apk` (profiles are in `eas.json`). `preview` and `production-apk` make an APK to install directly; `production` makes the AAB for Google Play. Before the first store build, see [Store builds](#store-builds).

## Store builds

`preview` and `production` builds read their settings from `eas.json`, not from `.env.local` (which never leaves your computer). `app.config.ts` stops either build with a message if something required is missing.

**Once, before the first build**
1. `npx eas-cli@latest login`, then `npx eas-cli@latest init`. Copy the project id it prints into `app.json` → `expo.extra.eas.projectId`. Push notifications need it.
2. Android map: create a Google Maps SDK key restricted to `com.worldwecare.app` and the app's SHA-256 fingerprints, then store it as a secret:
   `npx eas-cli@latest env:create --name GOOGLE_MAPS_API_KEY --value <key> --visibility secret --environment production --environment preview`
   Without it the build still works, and places show an "Open in Maps" button instead of a map.
3. iOS push: `npx eas-cli@latest credentials` → iOS → set up a push key.
4. On the backend server, set `APPLE_TEAM_ID` and `ANDROID_CERT_SHA256` so links open the app (see `../worldwecare.com/deployment.md`).

**Already set in `eas.json`**
- `EXPO_PUBLIC_API_URL=https://worldwecare.com`
- `EXPO_PUBLIC_APP_DOMAIN=worldwecare.com`

Change both there if the site moves. Store builds allow https only.

**Fixes without a new store build (`eas update`)**
- `npm run update:preview` or `npm run update:production` sends the current JavaScript to installed apps on that channel. They pick it up the next time they're opened.
- Use these scripts, not a bare `eas update`: the update is built on your computer, and without them it would point at the address in `.env.local` (your laptop).
- An update only reaches builds with the same `version` in `app.json`. Raise the version and make a new store build whenever native code changes: a new native package, a permission, an `app.json` plugin, an Expo SDK upgrade.

**Links that open the app** are listed twice, and the two lists must match: `APP_LINK_PAGES` / `APP_LINK_SECTIONS` in `app.config.ts` (Android) and in `../worldwecare.com/src/lib/app-links.ts` (iOS). Every path needs a screen in `src/lib/utils/web-path.ts`.

**Test on a development build, not only in Expo Go.** Expo Go can't show remote push, uses its own Maps key on Android, and doesn't open universal links. The `development` profile needs `expo-dev-client`: run `npx expo install expo-dev-client` before the first development build, then start the server with `npx expo start --go` when you want Expo Go instead.

## Tech stack

| Concern | Choice | Why |
|---|---|---|
| Navigation | Expo Router (file-based, `src/app/`) | Deep links for free; auth gate via `Stack.Protected` |
| Server data | TanStack Query | Caching, infinite scroll, refetch on app focus, retries |
| Client state | Zustand | Tiny stores for session and theme only |
| Forms | react-hook-form + zod | Same validation messages as the web (`signup-rules.ts`) |
| Images | expo-image | Caching and smooth loading for feed media |
| API types | `src/types/api-types.ts` | Copied from the backend docs; `npm run sync-types` refreshes it |

## Folder structure

```
Mobile/
├── src/
│   ├── app/                    # ROUTES ONLY: every file is a screen (Expo Router)
│   │   ├── _layout.tsx         # providers + auth gate (Stack.Protected)
│   │   ├── (auth)/             # signed out: login, signup, forgot-password
│   │   ├── verify-email.tsx    # signed in, email not confirmed
│   │   └── (app)/              # signed in
│   │       ├── (tabs)/         # Feed · Messages · Alerts · Profile
│   │       └── settings.tsx    # screens pushed over the tabs
│   ├── features/               # ONE FOLDER PER BACKEND MODULE
│   │   ├── auth/               # api/ hooks/ store/ schemas/ components/ index.ts
│   │   ├── feed/
│   │   └── profile/
│   ├── lib/
│   │   ├── api/                # HTTP client, ApiError, QueryClient, query keys
│   │   └── utils/              # media URLs, time-ago
│   ├── ui/                     # design-system components (AppText, Button, TextField, Screen, state views)
│   ├── theme/                  # tokens (web "Sky" palette, light + dark), useTheme()
│   ├── providers/              # AppProviders (SafeArea, QueryClient, StatusBar)
│   ├── config/env.ts           # EXPO_PUBLIC_* config
│   └── types/api-types.ts      # backend request/response types
├── scripts/sync-api-types.js
├── app.json · eas.json · .env.example
```

### Rules that keep it clean

1. **`src/app/` holds routes only.** Screens stay thin: they call hooks and render `ui/` components. No `fetch` in screens.
2. **A feature is a folder** with `api/` (endpoint calls), `hooks/` (TanStack Query wrappers), `components/`, an optional `store/` or `schemas/`, and an `index.ts` that is its public surface. Import `@/features/feed`, never deep paths from another feature.
3. **All HTTP goes through `src/lib/api/client.ts`.** It handles the base URL, cookies, the timeout, JSON, and turning every failure into an `ApiError`.
4. **Query keys live in `src/lib/api/query-keys.ts`.**
5. **No hex colours in components.** Use `useTheme().colors`.
6. **Use `@/` imports** (mapped to `src/`).

## Auth: how it works

The backend authenticates with **HttpOnly cookies** (`wwc-user-session`, `wwc-user-verified`); it has no bearer tokens. React Native's native networking keeps and resends cookies per host, so the client sends `credentials: "include"` and never handles the token itself.

`useSession` (in `features/auth/store`) is a small state machine:

| Status | How it's decided | What the user sees |
|---|---|---|
| `loading` | app start | native splash |
| `offline` | at start, the profile call got no answer (no connection, 5xx, 429) | "Can't reach World We Care", retries by itself; never the login screen |
| `signedOut` | `GET /api/user/profile` → 401 | `(auth)` stack |
| `unverified` | 403 with `needsVerification: true` | verify-email gate (checks every 15 s and on app focus) |
| `signedIn` | profile returned | `(app)` tabs |

Any 401 from any endpoint signs the user out (`setUnauthorizedHandler`). Login and signup call `refresh-verified` and then re-check the profile.

**Backend change recommended for production:** add `Authorization: Bearer` support and refresh tokens (see FEATURES.md → mobile gaps). When that lands, store the token with `expo-secure-store` (already installed) and change only `lib/api/client.ts`.

## Adding a feature (recipe)

1. Read its spec in `worldwecare.com/docs/features/<module>.md`.
2. Create `src/features/<name>/api/<name>-api.ts`, typed with `@/types/api-types` (for example `Feed.FeedPage`).
3. Add query keys, then hooks in `hooks/` (`useQuery`, `useInfiniteQuery` for cursor lists, `useMutation` + `invalidateQueries`).
4. Build components with `@/ui` and `useTheme()`.
5. Add the route file under `src/app/(app)/…` and keep it thin.
6. Run `npm run typecheck`.

## What's built

| Area | State |
|---|---|
| Architecture, API client, theming, UI kit | ✅ Design.md components (`src/ui`): Page/PageHeader wash, buttons, chips, segmented control, cards, stat tiles, status pills, empty states, avatars, list rows, toasts, sticky bar |
| Auth (account.md): login, 2-step signup, verify-email gate (resend + fix address), forgot + reset password | ✅ |
| Account (account.md): my profile, edit profile (photo/cover upload), public profile, followers/following, members + who to follow, block/unblock, notifications inbox, search, saved, progress + streaks + badges, journal + share + daily reflection, all settings (email, password, preferences, appearance, digest, blocked, deactivate/delete) | ✅ |
| Admin console (admin-content.md), `src/app/admin`: staff sign-in (separate admin cookie), dashboard with review queues, articles, campaigns (+review, attachments), events (+review/cancel), petitions, places (+review, geocode, reports), geography, gratitude queue, town heroes, library (themes, clips with embed/upload, reorder, comment moderation), 5 category managers, daily reflections | ✅ |
| Admin console part 2 (admin-core.md): members (ban/deactivate/activity/emails), admin team (roles, invites), post moderation + reports + banned words, chat rooms (members, messages), live moderation, admin bell (SSE on web, polling on phones), settings (general, email, storage, cache, streaming), email templates (+test send), payments, payouts, donations, ffmpeg, translations | ✅ |
| Feed list | basic card; reactions, comments, compose, video still to do |
| Messages | placeholder |
| Everything else in FEATURES.md | to do, module by module |

Admin calls go through `features/admin`; a 401 from `/api/admin/*` signs the *admin* out, never the member (see `lib/api/client.ts`).

Area colours live in `src/theme/tokens.ts` (`areas`); screens pick one with `useArea("journal")`.

Suggested build order: feed actions and comments → notifications → messaging (DMs, rooms) → content (articles, clips, events) → places and donations → settings.

## Known issues and next steps

- **Icons:** `@expo/vector-icons` now installs cleanly. Use `<Icon name="…" />` from `@/ui` (Material icons, the same set as MUI). Tab icons are still to be added.
- **Lint:** not set up for the same reason (`npx expo lint` once the conflict is fixed).
- **Deep links:** the email confirm/reset links open the website. Add universal links / app links (`scheme: "worldwecare"` is set) plus the backend endpoints listed in FEATURES.md.
- **Real-time:** the backend uses Server-Sent Events. That needs an SSE client (e.g. `react-native-sse`) when messaging is built.
- **Push notifications:** none on the backend yet (see FEATURES.md gaps).
- **Bundle ids:** `com.worldwecare.app` in `app.json` is a placeholder. Confirm it before the first store build.
- **Expo web:** not a target. Cookie auth across origins won't work there; the website is the web app.
