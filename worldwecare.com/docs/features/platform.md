# Platform — configuration, jobs, integrations, notifications, media, i18n

This file covers the parts of WorldWeCare that are not one product feature but that every feature relies on: environment variables, settings stored in the DB, scripts and scheduled jobs, external services (Stripe, MediaMTX, Resend, Google Translate, Nominatim, ffmpeg/sharp, link previews), middleware, email templates, in-app notifications, file uploads, and translations. Data models are documented separately in [data-models.md](./data-models.md).

> This module has no endpoints of its own. The routes it touches (settings, uploads, notifications, webhooks, MediaMTX, translations) are documented in the module files that own them. They are cross-referenced here.

## Table of contents
- [A. Environment variables & DB settings](#a-environment-variables--db-settings)
- [B. Background jobs, cron & scripts](#b-background-jobs-cron--scripts)
- [C. Webhooks & external integrations](#c-webhooks--external-integrations)
- [D. Middleware behaviour](#d-middleware-behaviour)
- [E. Email templates](#e-email-templates)
- [F. In-app notification types](#f-in-app-notification-types)
- [G. File uploads & media](#g-file-uploads--media)
- [H. i18n](#h-i18n)
- [Gaps & questions](#gaps--questions)

---

## A. Environment variables & DB settings

### A.1 Environment variables
These names come from a grep of `process.env.*` across `src/`, `prisma/`, `scripts/` and `next.config.ts`, plus `env()` in `prisma/schema.prisma`. **Only names are listed. Values are never documented.** None of these variables are visible to the mobile app.

| Name | Purpose | Where used |
|---|---|---|
| `DATABASE_URL` | MySQL connection string | `prisma/schema.prisma` (datasource) |
| `ADMIN_SESSION_SECRET` | HMAC key for the `wwc-admin-session` cookie. ⚠️ If unset, falls back to a hard-coded dev string | `src/lib/session.ts` |
| `USER_SESSION_SECRET` | HMAC key for `wwc-user-session`. It also derives the `wwc-user-verified` claim key, and is the fallback key for captcha and secret-box | `src/lib/session.ts`, `src/lib/captcha.ts`, `src/lib/secret-box.ts` |
| `CAPTCHA_SECRET` | Signs captcha challenges. Fallback order: `USER_SESSION_SECRET`, then a random key per process | `src/lib/captcha.ts` |
| `PAYMENTS_SECRET` | AES key that seals Stripe secret/webhook keys and payout details. The admin payments settings PUT refuses to save without it (or `USER_SESSION_SECRET`) | `src/lib/secret-box.ts` |
| `APP_URL` | Canonical public origin used to build links in emails and redirects. Required by the digest runner | `src/lib/app-url.ts`, `prisma/send-digests.ts` |
| `GOOGLE_TRANSLATE_API_KEY` | Google Translate key. Used only when the DB setting `translation.googleApiKey` is empty (the DB setting wins) | `src/lib/google-translate.ts` |
| `NOMINATIM_URL` | Overrides the Nominatim endpoint | `src/lib/geocode.ts` |
| `GEOCODER_CONTACT` | Contact address sent in the geocoder User-Agent | `src/lib/geocode.ts` |
| `GEOCODING_DISABLED` | Set to `"1"` to turn geocoding off | `src/lib/geocode.ts` |
| `FFMPEG_PATH` / `FFPROBE_PATH` | Explicit paths to the binaries. These win over a managed install and over PATH | `src/lib/ffmpeg.ts` (`process.env[envKey]`), `prisma/backfill-posters.ts` |
| `FFMPEG_HOME` | Install directory for the admin-managed ffmpeg (default `./.ffmpeg`) | `src/lib/ffmpeg.ts`, `prisma/backfill-posters.ts` |
| `FFMPEG_SHA256` | Expected archive digest for the managed install | `src/lib/ffmpeg.ts` |
| `MAX_UPLOAD_BODY_MB` | **Build-time** request body ceiling. Allowed range 16–65536, default 2048. next.config sets Next's limit to this value +256 MB | `src/lib/upload-limits.ts`, `next.config.ts` |
| `NODE_ENV` | `production` turns on `Secure` cookies. `development` turns on Prisma warn logs | `src/lib/session.ts`, `src/lib/db.ts` |
| `APPLE_TEAM_ID` | Apple Developer Team ID. Builds `/.well-known/apple-app-site-association` (iOS universal links); the route returns 404 when unset | `src/lib/app-links.ts` |
| `ANDROID_CERT_SHA256` | Comma-separated SHA-256 signing-certificate fingerprints (EAS/upload key **and** the Play app-signing key). Builds `/.well-known/assetlinks.json`; 404 when unset | `src/lib/app-links.ts` |
| `DEV_CORS_ORIGINS` | **Dev only.** Comma-separated extra origins allowed to call `/api/*` with credentials (the Expo web build). Default `http://localhost:8081,http://127.0.0.1:8081`; any `http://localhost:<port>` / `127.0.0.1:<port>` is allowed anyway. Ignored when `NODE_ENV=production` | `src/middleware.ts` |

Total: **19** variables.

### A.2 DB settings (`PlatformSetting` table, `platform_settings`)
Settings are key/value JSON rows. The group is the prefix before the first `.` (`src/lib/settings.ts#setSettings`). Reads go through an in-process cache. The TTL comes from `cache.defaultTtlSeconds` (default 30 s, clamped to 5–3600). Every write clears the cache. Starting values are seeded by `prisma/seed.ts`. Each route accepts only the keys on its own allow-list.

| Key | Meaning | Default (code / seed) | Edited by |
|---|---|---|---|
| `general.siteName` | Site name used in emails and metadata | "WorldWeCare" | `PUT /api/admin/settings/general` (any admin) |
| `general.tagline`, `general.description`, `general.textLogo`, `general.svgLogo`, `general.logoUrl` | Branding | seed | same |
| `general.faviconUrl` | Favicon (`src/lib/site-metadata.ts`) | "" | same |
| `general.supportEmail` | Support address in emails | "" | same |
| `general.appUrl` | Read by `payment-notify.ts` to build receipt links. ⚠️ Not on the allow-list and not seeded | "" | ⚠️ nobody |
| `email.provider` | Always `resend` | "resend" | `PUT /api/admin/settings/email` |
| `email.resendApiKey` | Resend API key. The GET returns it masked; a masked value sent back is ignored | "" | same |
| `email.fromEmail`, `email.fromName`, `email.replyToEmail` | Sender headers | seed | same |
| `email.enabled` | Master switch. When off, every send is logged FAILED/"skipped" | false | same |
| `storage.provider`, `storage.localPath` | Stored but only `local` is implemented | "local", "/uploads" | `PUT /api/admin/settings/storage` |
| `storage.maxFileMB` | Image size cap (1–1024) | 8 | same |
| `storage.maxVideoMB` | Video size cap (1–BODY_LIMIT_MB) | 512 | same |
| `storage.maxVideoSeconds` | Video duration cap (0 = none, max 86400) | 0 | same |
| `storage.publicBaseUrl` | Optional CDN prefix added to returned upload URLs | "" | same |
| `cache.enabled`, `cache.defaultTtlSeconds` | Settings cache switch and TTL | true / 300 (seed) | `PUT /api/admin/settings/cache`. `DELETE` purges the cache |
| `stream.enabled`, `stream.publicUrl`, `stream.pathPrefix`, `stream.apiUrl`, `stream.apiUser`, `stream.apiPass` (masked), `stream.playbackUrl`, `stream.allowedIps`, `stream.defaultVisibility` (PUBLIC/UNLISTED), `stream.requireEmailVerified`, `stream.autoRecord` | MediaMTX live streaming config | `src/lib/mediamtx.ts` | `PUT /api/admin/settings/stream` (**not MODERATOR**). `POST` runs a health check |
| `stream.maxDurationMin` (5–1440), `stream.maxConcurrentPerUser` (1–10), `stream.maxHeight` (240–2160), `stream.recordingRetentionDays` (0–3650, default 7) | Live limits. Values are clamped when written | `mediamtx.ts` | same |
| `payments.enabled`, `payments.mode` (test/live), `payments.publishableKey`, `payments.secretKey` (sealed), `payments.webhookSecret` (sealed), `payments.currency` ("usd"), `payments.creditRecipient` (net/gross), `payments.payoutFeeBasisPoints` (100), `payments.payoutMinCents` (1000), `payments.payoutHoldDays` (14), `payments.payoutMethods` (["PAYPAL","BANK"]), `payments.minDonationCents` (100), `payments.maxDonationCents` (500000) | Stripe and payout policy. Defaults are `PAYMENT_DEFAULTS` in `src/lib/payments.ts` | code | GET: any money admin. PUT: **OWNER only**, via `/api/admin/payments/settings`. Key prefixes are validated |
| `translation.googleApiKey` | Google Translate key (wins over the env var) | "" | admin translations routes (`src/lib/translations-admin.ts`) |
| `translation.showPicker` | Shows the language picker in the web UI | true | admin translations routes |
| `push.enabled` | Kill switch for mobile push (Expo). Absent = on | true (code) | ⚠️ no admin UI yet; set the row directly |
| `media.ffmpegPath`, `media.ffprobePath`, `media.ffmpegInstalledAt`, `media.ffmpegArchiveSha256`, `media.ffmpegSource` | Written by the admin managed-ffmpeg installer | "" | `src/lib/ffmpeg.ts` (admin media tools) |

**Mobile relevance:** mobile only sees the effects of these settings: upload limits (`GET /api/user/upload/video` returns `maxMB`/`maxSeconds`), donation config (`/api/public/donations/config`), and stream limits.

---
## B. Background jobs, cron & scripts

Sources: `package.json` scripts, `prisma/*.ts`, `prisma/*.sql`, `scripts/*.ts`, `.sweep-colours.pl`. **The repo has no scheduler.** It has no cron config, no queue, and no Vercel cron (`deploy/` holds only MediaMTX systemd/yml files). Only the digest needs a schedule (see B.2).

### B.1 All jobs
| # | npm script / file | Command | Schedule | Destructive | Mobile impact |
|---|---|---|---|---|---|
| 1 | `dev` | `next dev` | manual (development) | no | none |
| 2 | `build` | `prisma generate && next build` | deploy | no | API availability; MAX_UPLOAD_BODY_MB is baked in at build time |
| 3 | `start` | `next start` | always-on server | no | serves the API |
| 4 | `lint` | `next lint` | manual/CI | no | none |
| 5 | `typecheck` | `tsc --noEmit` | manual/CI | no | none |
| 6 | `db:generate` | `prisma generate` | deploy | no | none |
| 7 | `db:migrate` | `prisma migrate deploy` | every deploy | no | applies new migrations only (see Database changes below) |
| 8 | `db:seed` | `tsx prisma/seed.ts` | once on new install | no | creates owner admin, default settings, 4 core email templates |
| 9 | `db:seed-geo` | `tsx prisma/seed-geography.ts` | once | no | country picker / signup country list |
| 10 | `db:seed-posts` | `tsx prisma/seed-posts.ts` | demo only | no | sample feed; exits if any post exists |
| 11 | `db:seed-chat` | `tsx prisma/seed-chat.ts` | once | no | chat categories + rooms (rooms only if none exist) |
| 12 | `db:studio` | `prisma studio` | manual | no | none (DB GUI) |
| 13 | `db:seed-articles` | `tsx prisma/seed-articles.ts` | demo only | ⚠️ yes | upserts by slug - overwrites edits to seeded articles |
| 14 | `db:seed-events` | `tsx prisma/seed-events.ts` | demo only | ⚠️ yes | upserts seeded events by slug (overwrites edits) |
| 15 | `db:seed-library` | `tsx prisma/seed-library.ts` | demo only | ⚠️ yes | upserts themes/clips (overwrites seeded clip edits) |
| 16 | `db:backfill-posters` | `tsx prisma/backfill-posters.ts` | one-off repair | no | fills missing video posterUrl in clips/posts; no dry-run flag (writes immediately) |
| 18 | `media:sweep` | `tsx prisma/sweep-media.ts` | manual (dry run) | no | none |
| 19 | `media:sweep:apply` | `tsx prisma/sweep-media.ts --apply [--hours=N]` | manual/periodic (no cron defined) | ⚠️ yes | deletes unreferenced uploads older than grace (24h default) - mobile must attach uploaded media promptly |
| 20 | `db:seed-campaigns` | `tsx prisma/seed-campaigns.ts` | demo only | no | sample campaigns |
| 21 | `db:seed-petition-categories` | `tsx prisma/seed-petition-categories.ts` | once (required) | no | petition submit requires a category |
| 22 | `db:seed-campaign-categories` | `tsx prisma/seed-campaign-categories.ts` | once (required) | no | campaign submit requires a category |
| 23 | `db:seed-petitions` | `tsx prisma/seed-petitions.ts` | demo only | no | creates sample petitions and filler users |
| 24 | `db:seed-places` | `tsx prisma/seed-places.ts` | demo only | no | sample map places (own coordinates) + rooms |
| 25 | `db:seed-post-categories` | `tsx prisma/seed-post-categories.ts` | once | no | seeds GratitudeCategory (despite the name) |
| 26 | `db:seed-live-categories` | `tsx prisma/seed-live-categories.ts` | once (required) | no | going live requires a category |
| 27 | `media:thumbs` | `tsx prisma/backfill-thumbs.ts` | one-off (dry run) | no | none |
| 28 | `media:thumbs:apply` | `tsx prisma/backfill-thumbs.ts --apply` | one-off | no | creates -thumb image variants for old uploads |
| 29 | `theme:check` | `tsx scripts/check-theme-contrast.ts` | CI/manual | no | none (web palettes) |
| 30 | `counters:check` | `tsx prisma/recount-counters.ts` | manual | no | none |
| 31 | `counters:fix` | `tsx prisma/recount-counters.ts --apply` | manual repair | no | corrects like/save/member counters returned by APIs |
| 32 | `reports:check` | `tsx prisma/fix-report-duplicates.ts` | one-off after db push | no | none |
| 33 | `reports:fix` | `tsx prisma/fix-report-duplicates.ts --apply` | one-off after db push | ⚠️ yes | closes duplicate open reports |
| 34 | `donations:check` | `tsx prisma/diagnose-donations.ts` | manual diagnostics | no | none |
| 35 | `donations:sweep` | `tsx prisma/diagnose-donations.ts --apply` | manual | ⚠️ yes | marks stale PENDING donations FAILED |
| 36 | `db:seed-payment-emails` | `tsx prisma/seed-payment-emails.ts` | once | no | donation_receipt template |
| 37 | `db:seed-event-categories` | `tsx prisma/seed-event-categories.ts` | once (required) | no | event submit requires a category |
| 38 | `db:seed-gallery-placeholders` | `tsx prisma/seed-gallery-placeholders.ts [--only=..] [--clear]` | demo only | ⚠️ yes | writes placeholder photos into galleries; --clear removes them |
| 39 | `db:seed-town-heroes` | `tsx prisma/seed-town-heroes.ts` | demo only | no | categories + sample heroes |
| 40 | `db:seed-town-hero-categories` | `tsx prisma/seed-town-heroes.ts --categories-only` | once (required) | no | nomination requires a category |
| 41 | `heroes:check` | `tsx prisma/check-hero-categories.ts` | one-off migration | no | none |
| 42 | `heroes:fix` | `tsx prisma/check-hero-categories.ts --apply` | one-off migration | no | assigns a category to uncategorised heroes |
| 43 | `db:seed-digest-email` | `tsx prisma/seed-digest-email.ts` | once | no | daily_digest template |
| 44 | `digest:dry` | `tsx prisma/send-digests.ts --dry-run` | manual check | no | none |
| 45 | `digest:send` | `tsx prisma/send-digests.ts` | HOURLY cron (0 * * * *) - operator must wire it; no scheduler in repo | no | digest settings (PATCH /api/user/settings/digest) only take effect if cron runs |
| 46 | `follows:recount` | `tsx prisma/recount-followers.ts` | manual repair | no | fixes User.followerCount |
| 47 | `follows:check` | `tsx prisma/recount-followers.ts --dry` | manual | no | none |
| 48 | `i18n:extract` | `tsx scripts/extract-strings.ts [--apply] [--prune]` | after UI string changes | ⚠️ yes | --prune deletes web catalogue strings no longer in web source; it skips `mobile.` keys (`src/lib/i18n-extract.ts`), so app strings are safe |
| 49 | `i18n:status` | `tsx scripts/i18n-status.ts` | manual | no | none |
| 50 | `check:boundary` | `tsx scripts/check-client-boundary.ts` | CI/manual | no | none |
| 51 | `whats-in-the-db (no npm script)` | `npx tsx prisma/whats-in-the-db.ts` | manual | no | none (row counts) |
| 52 | `rename-fanbase-to-library.sql (no npm script)` | `run in MySQL BEFORE npm run db:migrate` | one-off migration | ⚠️ yes | renames fanbase tables to library_* in place |
| 53 | `.sweep-colours.pl (no npm script)` | `perl .sweep-colours.pl <files>` | one-off codemod | ⚠️ yes | none (rewrites Tailwind classes in source files in place) |
| 54 | `sweepStreams()` (no npm script) | `src/lib/live-streams.ts#maybeSweepStreams`, fire-and-forget from `GET /api/user/live` and `GET /api/user/live/[slug]` | at most once a minute, only while someone browses/watches live | ⚠️ yes | ends over-limit LIVE and 6 h-stale IDLE streams, reconciles stuck broadcasts, stamps `recordingDeletedAt` past retention |

### B.2 Notes on the jobs that matter
- **Database changes.** Every schema change is a migration in `prisma/migrations`.
  - Making one: edit `schema.prisma`, run `npm run db:new-migration`, read the SQL it wrote, then `npm run db:migrate`.
  - Deploying: run `npm run db:migrate` before starting the new version.
  - A database made before migrations existed (with `prisma db push`): run `npm run db:baseline` **once** first. It marks `0_init` as already applied and changes no tables. Back the database up before that first deploy.
  - Don't use `prisma db push` any more: it leaves the migration history wrong.
- **Event reminders.** No cron job needed. `src/instrumentation.ts` starts `src/lib/event-reminders.ts` with the server. Every 5 minutes it reminds everyone going to an event that starts within a day, and again within an hour. Each reminder is claimed in the database, so it goes out once.
- **Tests.** `npm test` runs `test/*.test.ts`. No database needed.
- **Daily digest (`digest:send`).** Needs an **hourly** cron: `0 * * * * cd <app> && npx tsx prisma/send-digests.ts` (from the header of `prisma/send-digests.ts`). It sends to members with `digestEnabled=true` whose local hour (`timezone`, or UTC when unset) equals `digestHour`, and whose `digestLastSentOn` is not already today's local date. The send date is claimed before the email goes out, so running the job twice is safe. A missed hour is not caught up. Without `APP_URL` the links in the email break. Use `--dry-run` (`digest:dry`) to select and build without sending. Sources: `src/lib/digest.ts`, `prisma/send-digests.ts`. ⚠️ Partial: the cron line is only documented in a code comment. Mobile impact: the digest toggle and hour (`PATCH /api/user/settings/digest`) have no effect until the operator sets up the cron.
- **Dry-run conventions.** These scripts change nothing unless given `--apply`: `media:sweep`, `media:thumbs`, `counters:*`, `reports:*`, `donations:*`, `heroes:*`, `i18n:extract`. `follows:recount` writes by default; `--dry` (`follows:check`) only reports. `digest` uses `--dry-run`. `db:backfill-posters` has **no** dry-run flag.
- **Media sweep.** `prisma/sweep-media.ts --apply [--hours=N]` deletes abandoned video uploads and any `UploadedFile` that `collectReferencedUrls` (`src/lib/media.ts`) does not find referenced, once it is older than the grace period (default 24 h). The same functions back the admin "Media cleanup" page. Mobile: attach uploaded media to content promptly.
- **Seeds.** Most seeds only create missing rows. The exceptions overwrite seeded rows by slug: `seed-articles`, `seed-events`, `seed-library`, `seed-places` (upsert), and `seed-petitions` (also creates filler users). **Required before members can submit:** event, live, petition, campaign and town-hero categories. `seed.ts` creates the OWNER admin with a fixed password in `prisma/seed.ts` (value withheld).
- **Live stream sweeper.** `sweepStreams()` in `src/lib/live-streams.ts` ends LIVE streams past their own `maxDurationMin` (`endedBy=LIMIT`) and IDLE streams older than 6 h (`STALE`), reconciles broadcasts whose publisher vanished (`reconcileStuck()`), and sets `LiveStream.recordingDeletedAt` on ENDED streams whose `recordingStoppedAt` is older than `stream.recordingRetentionDays` (0 = keep forever), mirroring MediaMTX's own `recordDeleteAfter`, which deletes the files. There is no cron: `maybeSweepStreams()` runs it at most once a minute (in-process throttle), fire-and-forget, from the live browse list and the watch API. With no live traffic nothing runs; the next request catches up. Owners also get `reconcileStuck(userId)` when creating a stream. Mobile: a recording past retention answers "This recording has been deleted."
- **Verification token cleanup.** The schema comment says the `@@index([expiresAt])` is "for a periodic cleanup job", but no such job exists. ⚠️ Unclear.

---

## C. Webhooks & external integrations

### C.1 Stripe — `POST /api/webhooks/stripe`
Source: `src/app/api/webhooks/stripe/route.ts`, `src/lib/donations.ts#applyStripeEvent`, `src/lib/stripe-events.ts`.
- No cookie auth. Security comes from the `stripe-signature` header, verified against the raw body with the sealed `payments.webhookSecret`. Runtime: Node.
- Responses: missing signature gives 400. No secret configured gives 500 (so Stripe retries). Bad signature gives 400. Handler error gives 500 (retry). Success returns `{ received: true, handled, note }`.
- Middleware exempts `/api/webhooks`, so the email-verification gate never redirects Stripe.
- Every write is a conditional `updateMany` on the expected prior status, so a replayed event is a no-op.

| Event | Effect |
|---|---|
| `checkout.session.completed`, `checkout.session.async_payment_succeeded` | Only acts if `payment_status === "paid"`. Reads the real Stripe fee from the balance transaction (if it can't, sets `feeUnknown=true` and fee 0). `netCents = gross − fee` when `creditRecipient="net"`, otherwise gross. Sets `availableAt = now + payoutHoldDays`. Moves the donation (`metadata.donationId`) from PENDING/FAILED to SUCCEEDED, then sends the `donation_receipt` email and the `DONATION_RECEIVED` in-app notification. A session with no metadata is recorded as an unattributed donation |
| `checkout.session.async_payment_failed`, `checkout.session.expired` | PENDING becomes FAILED (`failedAt`) |
| `charge.refunded`, `charge.refund.updated`, `refund.updated`, `refund.failed` | Reads the charge fresh and sets `refundedCents = round(netCents × refunded/gross)`. The status becomes REFUNDED, or SUCCEEDED again if the refund failed. A DISPUTED donation keeps its status and only records the amount. |
| `charge.dispute.created`, `.updated`, `.funds_withdrawn`, `.funds_reinstated`, `.closed` | Reads the dispute fresh. `warning_needs_response` and `warning_under_review` (a bank inquiry, no money taken): nothing. `won` and `warning_closed`: DISPUTED → REFUNDED (if `refundedCents > 0`) or SUCCEEDED. Anything else: SUCCEEDED/REFUNDED → DISPUTED, and the money leaves the recipient's balance. |
| a refund or dispute before its payment was credited | 500, so Stripe sends it again |
| anything else | `{ handled: false, note: "Ignored <type>" }` |

Mobile: never call this endpoint. After Stripe Checkout, the "thanks" redirect credits nothing; donation history updates only when the webhook arrives.

### C.2 MediaMTX auth hook — `POST /api/mediamtx/auth` (also `GET`)
Source: `src/app/api/mediamtx/auth/route.ts`, `src/lib/live-streams.ts#authoriseStream`, `deploy/mediamtx/mediamtx.yml` (`authHTTPAddress: https://worldwecare.com/api/mediamtx/auth`).
MediaMTX calls this for every publish or read request. It returns a bare **200 (allow)** or **401 (deny)**. It denies when: streaming is disabled; the caller IP is not in `stream.allowedIps` (if that list is set); the body is unparseable; the action is `api`/`metrics`/`pprof`; the path is not `<pathPrefix><slug>`; or `authoriseStream` refuses. Publishing requires a valid `LiveStreamGrant` token, passed as MediaMTX `token`/`password`. Reading is authorised by the stream's visibility. Grant use is recorded (`useCount`, `lastIp`). Mobile: viewers play HLS from `stream.playbackUrl`, and the broadcaster publishes over WHIP with the grant token (see the messaging-live module).

### C.3 Resend email
`src/lib/email.ts` makes one REST POST to `https://api.resend.com/emails` (no SDK). Config comes from the `email.*` settings. Templates use `{{var}}` substitution. Every attempt writes an `EmailLog` row (QUEUED, then SENT/FAILED, with `providerId` and `errorMessage`). A send is skipped or failed when the template is disabled, `email.enabled` is false, or the API key or from address is missing. There is no retry queue.

### C.4 Google Translate
`src/lib/google-translate.ts` calls `translation.googleapis.com/language/translate/v2` with the key from the DB setting, falling back to the env var. It is used for (a) admin UI string translation (`/api/admin/translations/translate`) and (b) on-demand member-content translation, `POST /api/user/translate-content`. That route takes `{ refs: [{kind,id,field}] }` (IDs only, never free text), works signed out, and is rate-limited per IP. Results are cached in `ContentTranslation`, keyed by `(kind, refId, field, localeCode)`, and invalidated by `sourceHash`.

### C.5 Nominatim geocoding
`src/lib/geocode.ts` (used by `src/lib/places-admin.ts`) geocodes a Place's address **once when it is saved or re-geocoded**, never when a page renders. Requests are throttled to about 1/s through an internal scheduler and carry the User-Agent `WorldWeCare/1.0 (+GEOCODER_CONTACT)`. The result is stored in `latitude`/`longitude`/`geocodedAt`, and failures in `geocodeError`. Can be disabled with `GEOCODING_DISABLED=1`.

### C.6 ffmpeg / sharp
- **sharp** (`src/lib/image-variants.ts`) re-encodes raster uploads. It auto-rotates, caps the long edge at 1600 px, and writes a 480 px `-thumb` variant. Images over 50 MP are refused as decompression bombs. SVG/ICO are passed through unchanged.
- **ffmpeg/ffprobe** (`src/lib/ffmpeg.ts`, `src/lib/video.ts`) convert uploaded video. The binary is found in this order: `FFMPEG_PATH` env, then the managed install (`media.ffmpegPath`), then `FFMPEG_HOME`, then PATH. Admins can install a managed ffmpeg from an allow-listed URL, with SHA-256 verification.

### C.7 Link previews
`GET /api/user/link-preview` (`src/lib/link-preview.ts#fetchLinkPreview`) fetches only http(s) URLs, with a short timeout and a response-size cap, and connects only to public addresses, checked after the DNS lookup and on every redirect.

**Speed limits:** `src/lib/spam-guard.ts` holds how fast one member may post, comment, message, react, report, submit and upload. Past a limit the API answers 429 `{ error, retryAfter }`. The chatroom panic button has none.

The link preview returns `{ title, description, image, siteName, ... }` built from `og:*`/`<title>` tags, or null.

### C.8 Embeds
Library clips of kind EMBED store the pasted URL. `src/lib/embeds.ts` turns it into an allow-listed iframe src (YouTube, Vimeo, Spotify) at render time. Mobile needs its own player mapping.

---

## D. Middleware behaviour
Source: `src/middleware.ts` (edge runtime, no DB access).
1. **Matcher:** runs on everything except `_next/static`, `_next/image`, `favicon.ico`, `uploads/`, and paths ending in a static extension (png, jpg, jpeg, gif, webp, svg, ico, css, js, map, txt, xml, json, woff, woff2, ttf).
2. **Admin pages** (`/admin`, `/admin/*` except `/admin/login`): without a valid `wwc-admin-session` signature, redirects to `/admin/login?next=<path>`. Note: `/api/admin/*` is **not** checked here; the route handlers check it themselves.
3. **Unverified members:** exempt prefixes are `/verify-email`, `/verify`, `/verify-email-change`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/terms`, `/privacy`, `/contact`, `/api/user/auth`, `/api/public`, `/admin`, `/api/admin`, `/api/webhooks`. For any other path: no session cookie, or an invalid one, passes through. A valid session whose `wwc-user-verified` claim is missing or belongs to a different user id gets **403 `{ error: "Confirm your email address first.", needsVerification: true }`** on `/api/*`, or a redirect to `/verify-email` for pages.
   `/.well-known` is exempt too (app-link verification files must never redirect). Exempt entries match the exact path, `<prefix>/…` or `<prefix>?…`.
4. **Dev CORS** (never in production): for `/api/*` requests whose `Origin` is a local Expo web origin (`http://localhost:<port>`, `http://127.0.0.1:<port>`, or one in `DEV_CORS_ORIGINS`), answers `OPTIONS` preflights with 204 and adds `Access-Control-Allow-Origin` / `-Credentials: true` / `Vary: Origin` to every response, including the 403 above.
5. The real enforcement is `getCurrentUser()` / `getCurrentAdmin()` inside each route. Middleware is only signature checks.

Mobile: send both cookies (`wwc-user-session`, `wwc-user-verified`); the native cookie jar does this (`credentials: "include"`). A `needsVerification: true` 403 from **any** member call (not only the profile load) goes through `reportApiError` → `setNeedsVerificationHandler` (`Mobile/src/lib/api/client.ts`, registered in `Mobile/src/app/_layout.tsx`): while signed in, the app re-runs the session check once (`useSession.refresh()`). That re-mints the verified cookie via `POST /api/user/auth/refresh-verified` if the email is in fact confirmed (and then refetches active queries); otherwise the member moves to the verify-email screen. Admin calls (`/api/admin/*`) never trigger it.

---
## E. Email templates
Templates live in the `EmailTemplate` table. Admins edit them at `/admin/settings/email-templates` (`/api/admin/email-templates*`). The first four slugs are protected from deletion (`PROTECTED_SLUGS` in `src/app/api/admin/email-templates/[id]/route.ts`). Seeds only create missing templates, so admin edits are never overwritten. Links in emails point at **web** URLs. The app has matching screens (`/verify`, `/verify-email-change`, `/reset-password`) backed by `POST /api/user/auth/verify-email`, `POST /api/user/auth/confirm-email-change` and `POST /api/user/auth/reset-password`; they open from `worldwecare://…` links, and from the website URLs once iOS universal links / Android app links are configured for the production domain.

**App links.** The verification files are route handlers built from env, so nothing secret is committed:
- `GET /.well-known/apple-app-site-association` (`application/json`, no extension, no redirect): `applinks.details[0].appIDs = ["<APPLE_TEAM_ID>.com.worldwecare.app"]`, with components for each of `/verify`, `/verify-email-change`, `/reset-password`, `/post`, `/events`, `/articles`, `/places`, `/chatrooms`, `/messages`, `/live`, `/u` (exact and `/*`), plus `webcredentials`. Returns 404 when `APPLE_TEAM_ID` is unset.
- `GET /.well-known/assetlinks.json`: `delegate_permission/common.handle_all_urls` for package `com.worldwecare.app` with the fingerprints from `ANDROID_CERT_SHA256`. Returns 404 when unset.
- Source: `src/lib/app-links.ts`. The path list mirrors the Android intent filters in `Mobile/app.config.ts`; keep them in step. Paths not on the list (petitions, campaigns, town heroes, gratitude, library, settings) stay in the browser. An opened link is routed by Expo Router's file routes, so a web-only shape such as `/live/<slug>/broadcast` or `/events/category/<slug>` lands on the app's "Not found" screen (⚠️ Gaps 14).
- Inside the app, website paths from notifications, pushes and search go through `appRouteFor` (`Mobile/src/lib/utils/web-path.ts`). It also accepts full `https://<API host or EXPO_PUBLIC_APP_DOMAIN>/…` links, and maps `/verify`, `/verify-email`, `/verify-email-change`, `/reset-password` (token kept), `/login`, `/signup` and `/forgot-password`. Middleware exempts `/.well-known` from the verification gate so these never redirect.
- Mobile side: `Mobile/app.config.ts` adds `ios.associatedDomains` (`applinks:<domain>`, `applinks:www.<domain>`) and Android `intentFilters` (autoVerify) from `EXPO_PUBLIC_APP_DOMAIN`. Needs a dev/store build, and the site must be served over HTTPS on that domain.

| Slug | Seeded by | Trigger (sender) | Recipient | Variables | Subject (seed) |
|---|---|---|---|---|---|
| `welcome` | `prisma/seed.ts` | Once, right after a member first confirms their email (`confirmEmailToken` in `src/lib/verification.ts`, used by `/verify` and `POST /api/user/auth/verify-email`). Best-effort. Also available through admin "send email" or "test" | Member | name, email, siteName, appUrl | "Welcome to {{siteName}}, {{name}}" |
| `email_confirm` | `prisma/seed.ts` | Signup and `POST /api/user/auth/resend-verification` (`sendConfirmationEmail`). Also reused for an email-change request (`sendEmailChangeEmail`, sent to the **new** address) | Member | name, siteName, appUrl, confirmLink (`<app>/verify?token=…`, 24 h; email change: `<app>/verify-email-change?token=…`, 1 h) | "Confirm your email on {{siteName}}" |
| `password_reset` | `prisma/seed.ts` | `POST /api/user/auth/forgot-password` (`sendPasswordResetEmail`). Also admin `POST /api/admin/users/[id]/reset-password` (same real 10-minute token) | Member | name, siteName, appUrl, resetLink (`<app>/reset-password?token=…`), minutes (=10) | "Reset your {{siteName}} password" |
| `password_reset_confirmed` | `prisma/seed.ts` | After a password reset (`/api/user/auth/reset-password`) and after a settings password change (`/api/user/settings/password`), via `sendPasswordChangedEmail` | Member | name, supportEmail, siteName, appUrl | "Your {{siteName}} password was changed" |
| `donation_receipt` | `prisma/seed-payment-emails.ts` | Stripe webhook, on a donation's first transition to SUCCEEDED (`src/lib/payment-notify.ts#sendDonationReceipt`) | Donor email from Stripe | name, amount (formatted gross), cause, date, siteName, appUrl | "Your {{amount}} donation to {{cause}}" |
| `daily_digest` | `prisma/seed-digest-email.ts` | Hourly digest runner (`src/lib/digest.ts#runDigest`) | Opted-in members at their local hour | name, siteName, appUrl, quote, attribution, question, streakLine, suggestion, settingsUrl | "{{siteName}} — your morning" (preview text `{{suggestion}}`) |

Admin tools: `POST /api/admin/users/[id]/send-email` sends any template to a user. Default variables are name, email, siteName, appUrl, supportEmail and placeholder confirm/reset links, and the request body can override them. `POST /api/admin/email-templates/[id]/test` sends a test. Every send is logged in `EmailLog`.

---

## F. In-app notification types
`UserNotification` rows are created by `createUserNotification` / `createManyUserNotifications` (`src/lib/notifications.ts`). Both are best-effort and never throw. Members read them with `GET /api/user/notifications?cursor=&limit=` (limit 10–50, default 25; keyset cursor `<ISO>_<id>`; response `{items,nextCursor,unread}`) and mark them read with `POST /api/user/notifications/read` (`ids?`; omit to mark all). **Push:** after the row is written, both helpers fire-and-forget `sendPushToUsers` (`src/lib/push.ts`). It posts to the Expo push API (`https://exp.host/--/api/v2/push/send`, chunks of 100, 5 s timeout, never throws) for every `DevicePushToken` of the recipients. Payload: `title`, `body`, `data: { url: actionUrl }`, Android channel `default`. Tickets with `DeviceNotRegistered` delete the token. Kill switch: setting `push.enabled` (default true). Inactive and banned users are skipped; their tokens are removed on deactivate, delete, admin ban and admin delete. DMs deliberately create no notification, and so no push. Titles and bodies are English (written once, server-side). Devices register with `POST /api/user/push-tokens` and unregister with `DELETE /api/user/push-tokens` (account.md → Notifications → Push). There is still **no SSE for member notifications**: the web polls, and the app also refreshes the inbox when a push arrives. `actionUrl` values are web paths that mobile maps to screens (`Mobile/src/lib/utils/web-path.ts#appRouteFor`). Every `actionUrl` in the table below has an app route (`/settings/donations` and `/settings/payouts` open the Money screen). A tapped inbox row with an unmapped path opens on the website in an in-app browser; a tapped **push** with an unmapped or empty url opens the Notifications tab.

**Mobile handling** (`Mobile/src/features/notifications/`): every `UserNotifType` has an icon and colour (`utils/notification-meta.ts`, an exhaustive `switch`, so a new enum value fails type-checking until it gets one). Push (`push.ts`): permission is never asked on cold start, only after the one-time primer card or from the Settings row; the Android channel `default` is created before asking; the token is re-registered (no prompt) on every signed-in launch and when returning from system settings; foreground pushes show a banner and refresh the inbox; taps (including the one that cold-started the app) are routed once each; sign-out deletes the token before the session goes and also hands it to logout. Push is skipped on web, simulators, and builds without an EAS project id. The inbox polls every 30 s while open.

### F.1 UserNotifType (member)
| Type | Created by | Recipient | Title / body |
|---|---|---|---|
| `CHAT_REPLY` | `src/lib/chat-user.ts#postMessage` (published reply) | Parent message author | "<sender\|Someone> replied to you" / first 120 chars or "Sent an image" → `/chatrooms/<slug>` |
| `CHAT_MENTION` | `chat-user.ts#postMessage` (`mentions[]`) | Mentioned ACTIVE members | "<sender> mentioned you in <room>" → `/chatrooms/<slug>` |
| `CHAT_REACTION` | `chat-user.ts#toggleReaction` (on add) | Message author | "Someone reacted <emoji> to your message" |
| `CRISIS_ALERT` | `chat-user.ts#panicAlert` | Room MODERATOR members | "Crisis alert in <room>" / "A member asked for urgent help…" |
| `POST_LIKE` | `src/lib/posts-feed.ts` (new reaction) | Post author | "<name> <reaction verb> your post" → `/post/<id>` |
| `POST_COMMENT` | `src/lib/comments.ts` | Post author | "<name\|Someone> commented on your post" → `/post/<id>` |
| `FOLLOW` | `src/lib/follows.ts#followUser` | Followed user | "<name> started following you" → `/u/<followerId>` |
| `DIRECT_MESSAGE` | ⚠️ **never created** | — | — |
| `EVENT_APPROVED` / `EVENT_REJECTED` | `src/lib/events.ts#reviewEvent` | Host | "Your event was approved" / "…wasn't approved" + "Reason: …" |
| `EVENT_CANCELLED` | `events.ts#cancelEvent` | All RSVPs | "An event you're going to was cancelled" |
| `EVENT_UPDATED` | `events.ts` (host changes a public event) | All RSVPs | the new time or place |
| `EVENT_REMINDER` | `event-reminders.ts` | All RSVPs | a day and an hour before |
| `COMMENT_REPLY` | article comments | Whoever was replied to | who replied |
| `PLACE_APPROVED` / `PLACE_REJECTED` | `src/lib/places-admin.ts#reviewPlace` | Submitter | "Your place was added" / "…wasn't added" |
| `PETITION_APPROVED` / `PETITION_REJECTED` | `src/lib/petitions-admin.ts` | Creator | "Your petition is live" / "…wasn't approved" |
| `CAMPAIGN_APPROVED` / `CAMPAIGN_REJECTED` | `src/lib/campaigns-admin.ts` | Submitter | "Your campaign is live" / "…wasn't approved" |
| `DONATION_RECEIVED` | `src/lib/payment-notify.ts#notifyDonationReceived` (webhook) | Recipient | "<donor\|Someone> donated $X" / "Towards <cause>. It can be withdrawn from <date>." → `/settings/donations` |
| `PAYOUT_APPROVED` / `PAYOUT_PAID` / `PAYOUT_REJECTED` | `payment-notify.ts#notifyPayout` (from `/api/admin/payouts/[id]`). REVERSED also uses `PAYOUT_REJECTED` ("…withdrawal came back") | Requester | "Your $X withdrawal was approved" / "$X is on its way" / "…wasn't sent" → `/settings/payouts` |
| `TOWN_HERO_APPROVED` / `TOWN_HERO_REJECTED` | `src/lib/town-heroes.ts` (review) | Nominator | "Your nomination is up" / "…wasn't published" |
| `SYSTEM` | `src/lib/gratitude.ts#moderateGratitude`, `src/lib/gratitude-comments.ts` | Gratitude author | "Your gratitude post was approved/wasn't approved"; "<name> replied to your gratitude post" → `/gratitude` |
| `SYSTEM` (chat) | `chat-user.ts` join request in a CRISIS/CAVALRY room, join review by a room moderator, `chat-admin.ts` admin approving a PENDING member, `chat-user.ts#postMessage` (first message held) | Room moderators / the requester | "Join request in <room>"; "You're in: <room>" / "Your request to join <room> wasn't approved"; "A first message is waiting in <room>" → `/chatrooms/<slug>` |

No notifications are sent for confession moderation, confession comments, article/clip comment replies, petition signatures, or DMs.

### F.2 AdminNotifType (admin inbox)
`createForAllAdmins` (`src/lib/admin-notifications.ts`) writes one row per **active** admin. Admins read them through `GET /api/admin/notifications`, `POST /api/admin/notifications/read`, and SSE `GET /api/admin/notifications/stream` (bell payload `{unread, items}`).

| Type | Created by | Title / message → actionUrl |
|---|---|---|
| `USER_SIGNED_UP` | `src/app/api/user/auth/signup/route.ts` | "<name> joined" / email → `/admin/users/<id>` |
| `POST_REPORTED` | `src/lib/posts-user.ts` (post/comment report); `chat-user.ts#reportMessage`, `#panicAlert` | "Post reported (<reason>)", "Comment reported (…)", "Chat message reported", "URGENT: crisis alert in <room>" → `/admin/posts/reports` or `/admin/chatrooms` |
| `EVENT_PENDING` | `events.ts#submitEvent` | "An event is waiting for review" → `/admin/events?status=PENDING` |
| `PLACE_PENDING` | `places-admin.ts#submitPlace` | "A place is waiting for review" |
| `PLACE_REPORTED` | `src/lib/place-reports.ts` | "A place was reported" → `/admin/places?reports=1` |
| `PETITION_PENDING` | `src/lib/petitions.ts` | "A petition is waiting for review" |
| `CAMPAIGN_PENDING` | `src/lib/campaigns.ts` | "A campaign is waiting for review" |
| `USER_EMAIL_VERIFIED`, `USER_BANNED`, `USER_DELETED`, `POST_REMOVED`, `CONFESSION_PENDING` | ⚠️ **never created** (the enum values exist; only the AdminAction log uses the same names) | — |

### F.3 SSE streams (real-time)
`/api/admin/notifications/stream`, `/api/user/chatrooms/[slug]/stream`, `/api/user/messages/conversations/[id]/stream`, `/api/user/live/[slug]/comments/stream`. These are documented in their own modules.

---
## G. File uploads & media

### G.1 Storage
- Files are stored on local disk under `public/uploads/<category>/` and served by Next as `/uploads/<category>/<file>` (`src/lib/upload.ts`). If `storage.publicBaseUrl` is set, it is prepended to the returned URL (CDN). `storage.provider` is only ever `local`. ⚠️ No S3 support.
- File names: `<base36 timestamp>-<16 hex>.<ext>`. The category is sanitised to `[a-z0-9-]`, at most 40 chars, default `misc`.
- Every file, and every thumbnail, gets an `UploadedFile` row (`url` unique, `relPath`, `category`, `bytes`, `mime`, `ownerId`, `ownerKind` USER/ADMIN/SYSTEM) through `recordUpload` in `src/lib/media.ts`.

### G.2 Image uploads
| | Member: `POST /api/user/upload` | Admin: `POST /api/admin/upload` |
|---|---|---|
| Body | `multipart/form-data`, field `file` | `file` + `category` (e.g. `logos`, `favicons`, `avatars`; default `misc`) |
| Category | always `posts` | from the form |
| Response | `{ ok: true, url, thumbUrl, width, height }` or 400 `{ ok:false, error }` | `{ ok, url, thumbUrl?, width?, height? }` |

- **Allowed MIME:** `image/png`, `image/jpeg`, `image/webp`, `image/gif`, `image/svg+xml`, `image/x-icon`, `image/vnd.microsoft.icon`. Members may upload only the first four. SVG and ICO are for staff, because an SVG can carry scripts; the server also sends `nosniff` on `/uploads` and a sandbox policy on `.svg` (`next.config.ts`). If nginx serves `/uploads` itself, set the same headers there.
- **Size limit:** `storage.maxFileMB` (default 8 MB, admin range 1–1024). It is checked against the uploaded bytes.
- **Variants** (`src/lib/image-variants.ts`): raster images are auto-rotated and re-encoded as WebP with the long edge ≤ **1600 px**. A **thumbnail** with long edge ≤ **480 px** is saved as `<stem>-thumb.webp`; `thumbUrlFor(url)` (`src/lib/image-urls.ts`) derives its URL: always `.webp`, none for SVG/GIF/ICO/AVIF, and optimistic (older uploads may have no thumbnail, so renderers fall back to the original on error). Inputs over **50 megapixels** are refused. SVG, GIF and ICO pass through unchanged.
- **Mobile** (`Mobile/src/features/media/api/upload-api.ts`): `uploadImage` returns the URL; `uploadImageDetailed` returns `{ url, thumbUrl, width, height }`. Both refuse a MIME type outside the allow-list before uploading (`checkImage`, translated message); the picker asks iOS for a JPEG rendition so HEIC never reaches the server. ⚠️ `storage.maxFileMB` is not exposed to members, so the app cannot pre-check image size; the server's "File larger than N MB limit." is shown instead (Gaps 12). Posts allow at most **6** images (`MAX_IMAGES` in `src/lib/posts-write.ts`, mirrored by the post composer). `Mobile/src/lib/utils/media.ts` has `thumbUrlFor` / `mediaThumbUrl` (same rule as the server) for list rows and grids.

### G.3 Video uploads & processing
Source: `src/lib/video-upload.ts`, `src/lib/video.ts`, `src/lib/video-status.ts`, routes `/api/user/upload/video` and `/api/admin/upload/video`.
1. `GET /api/user/upload/video` returns the limits `{ maxMB, maxSeconds, … }`.
2. `POST /api/user/upload/video`: the request body is the **raw file bytes** (not multipart). Send `Content-Type: video/*` (also accepted: `application/octet-stream`, `application/mp4`) and the header `X-Filename` (URI-encoded). Members must have a **verified email** (otherwise 403). Errors: 415 wrong type; 413 if larger than `storage.maxVideoMB` (default 512 MB; `Content-Length` is checked before streaming); 400 for empty or interrupted uploads. Success: **201 `{ ok: true, id }`**. Category is `clips` for members; admins set it with `?category=`.
3. Status flow (`VideoStatus`): `UPLOADING` → `QUEUED` → `PROCESSING` → `READY` | `FAILED`. The in-process converter uses ffmpeg to produce H.264/AAC MP4 (`-crf 23`, `+faststart`, even dimensions, long edge ≤ 1920) plus a JPEG poster frame. `storage.maxVideoSeconds` is enforced (0 = unlimited). A PROCESSING row whose heartbeat is older than 90 s counts as stale and is nudged back into the queue.
4. Poll `GET /api/user/upload/video/[id]` for `{ id, status, percent, etaSeconds, stage, message, url, posterUrl, width, height, durationSec, error }`. `stage` is a machine key (`inspect`, `convert`, `poster`, `verify`, `finish`); `message` is the English text to show ("Checking the video…", "Converting so it plays on every device…", "Picking a thumbnail…", "Making sure it plays…", "Almost done…"; "Waiting for a slot…" while QUEUED, "Ready", "Something went wrong"). Each poll also nudges the queue. 404 = gone or not yours. `DELETE` on the same path discards the video (`{ ok }`).
   Mobile (`Mobile/src/features/media/api/video-api.ts`): `checkVideoLimits` refuses, before uploading, a non-video MIME type, a file over `maxMB`, or one longer than `maxSeconds` (0 = no cap), each with a translated message. The upload uses XHR so it reports progress and can be cancelled. `waitForMemberVideo` polls every 1.5 s (4 s after a network error) and stops on 404/401.
5. Final URLs: `/uploads/videos/<assetId>.mp4` and `/uploads/videos/<assetId>.jpg` (with the CDN prefix if set). Content rows (posts, petitions, confessions, gratitude) store `{ assetId, url, posterUrl, width, height, durationSec }`, resolved server-side from a READY asset the uploader owns (`src/lib/attached-media.ts#resolveAttachedVideo`). Clients send the `assetId`, never a URL.

### G.4 Deletion rules
- `deleteMediaByUrls(urls, { ownerId | allowAnyOwner })` (`src/lib/media.ts`) only deletes files that have an `UploadedFile` row, and only when the owner matches, unless an admin purge sets `allowAnyOwner`. A URL with no row is never deleted. Deleting an image also deletes its `-thumb`.
- Orphans (files nothing references, older than a 24 h grace period) are removed only by `media:sweep --apply` or the admin Media cleanup page. A file mentioned anywhere in the database counts as referenced.

---

## H. i18n
- **Locales:** the `Locale` table (BCP-47 `code`, `name`, `nativeName`, `direction` LTR/RTL, `isEnabled`, `sortOrder`). English (`en`, `DEFAULT_LOCALE`) is the source language and always enabled.
- **UI strings:** `TranslationString` (dotted `key`, `english`, `sourceHash`, `context`) and `Translation` (per locale; `source` GOOGLE/HUMAN; `reviewedAt`). `scripts/extract-strings.ts` (`i18n:extract`) loads keys from the source code. Admins manage them under `/api/admin/translations/*` (locales, strings, extract, translate, content). Machine translation uses Google.
- **How clients get them:** `src/app/layout.tsx` reads the `wwc-locale` cookie, resolves it to an enabled locale (unknown codes fall back to `en`), loads that locale's messages with `getMessages()` (per-process cache, 60 s TTL, cleared on admin save), and passes them to `<LocaleProvider>`. The web picker sets the cookie client-side (`max-age` 1 year). The picker is shown only when `translation.showPicker` is on.
- **API for apps:** `GET /api/public/locales` lists the enabled locales; `GET /api/public/i18n/<code>` returns `{ locale, direction, messages }` for one (unknown or disabled codes fall back to `en`; missing keys are absent, so fall back to English). Cached 60 s.
- **Mobile app strings:** the app pushes its own UI strings (keys `mobile.<area>.<name>`, `context` `mobile:<file>`) with `POST /api/admin/translations/mobile-strings` `{ strings:[{key,english,context}], dryRun?, prune? }` (OWNER/ADMIN; `npm run i18n:push-mobile` in `Mobile/`, see `Mobile/docs/i18n.md`). Changed English makes translations stale, the same as the web extractor. The web extractor's `--prune` never removes `mobile.` keys. The admin list takes `scope=web|app`. The app loads `GET /api/public/i18n/<code>?scope=app` (only `mobile.*` + `error.*`) and sends `x-wwc-locale` when its language isn't English.
- **Member content:** `POST /api/user/translate-content` `{ refs:[{kind,id,field}] }` translates content on demand into the viewer's locale. It works signed out, is rate-limited per IP, and caches results in `ContentTranslation`.

---

## Gaps & questions
**Gaps**
1. The digest has no scheduler; the operator must add an hourly cron.
2. ~~`sweepStreams()` is never called, and `recordingDeletedAt` is never set.~~ Fixed: `maybeSweepStreams()` runs it at most once a minute from the live list/watch APIs, and the sweep stamps `recordingDeletedAt` past retention (§ B.2). Nothing sweeps while there is no live traffic.
3. ~~No push notifications and no device-token model.~~ Fixed: `DevicePushToken` + `POST`/`DELETE /api/user/push-tokens`; every in-app notification is mirrored as an Expo push (§ F). `push.enabled` has no admin UI yet.
4. Unused enum values: `UserNotifType.DIRECT_MESSAGE`; `AdminNotifType` `USER_EMAIL_VERIFIED`, `USER_BANNED`, `USER_DELETED`, `POST_REMOVED`, `CONFESSION_PENDING`. New confessions and gratitude posts do not alert admins.
5. Gratitude notifications use the `SYSTEM` type.
6. ~~No API for the UI translation catalogue or the locale list.~~ Fixed: `GET /api/public/locales`, `GET /api/public/i18n/[locale]`.
7. ~~The admin reset-password email carries a placeholder link with no token.~~ Fixed: it now sends the same real reset link as "Forgot password".
8. ~~The `welcome` template is never sent.~~ Fixed: sent once after the first email confirmation.
9. `general.appUrl` is read but cannot be edited or seeded.
10. ~~The member image upload response drops `thumbUrl`, `width` and `height`.~~ Fixed.
11. The verification-token cleanup job referenced in the schema does not exist.
12. Members cannot read the image limits. `GET /api/user/upload/video` returns `{ maxMB, maxSeconds }` for video, but nothing returns `storage.maxFileMB` (or the MIME allow-list) for images, so the app cannot refuse an oversized photo before uploading it. Proposed: `GET /api/user/upload` → `{ maxMB, mimeTypes }`; the app's `checkImage(image, maxMB)` already takes the number.
13. Deleting a gratitude entry (`src/lib/gratitude.ts#deleteGratitude`) frees its video but not its photo. `imageUrl` should go through `deleteMediaByUrls([imageUrl], { ownerId })`, as post deletes do. Until then the file waits for `media:sweep --apply`.
14. App links with no matching app file route (`/live/<slug>/broadcast`, `/<area>/category/<slug>`) open the app's "Not found" screen. A `Mobile/src/app/+native-intent.tsx` that rewrites incoming paths through `appRouteFor` would fix it.
15. A password-reset link opened while signed in cannot reach `/reset-password`, which lives in the signed-out `(auth)` group. `/verify` and `/verify-email-change` are root-level and work in any state.

**Questions**
- Who runs the digest cron and the media sweep in production, and how often?
- Should DMs create notifications and push? (Currently no, deliberately.)
- ~~Will mobile need translation keys that are not in the web source?~~ Answered: yes. They are pushed as `mobile.*` keys (§ H), and `--prune` never removes them.
- Is S3/CDN storage planned?
