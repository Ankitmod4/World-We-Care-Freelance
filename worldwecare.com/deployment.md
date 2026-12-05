# Deploying the World We Care backend

The checklist for putting this backend (the Next.js app in `worldwecare.com/`) on a live server. It serves the website, the admin panel and the API the mobile app uses.

**Keep this file current.** Any change that needs a step on the server, such as a new setting, job, migration or one-off script, gets a line here in the same commit.

- [1. First time on a new server](#1-first-time-on-a-new-server)
- [2. Every deploy](#2-every-deploy)
- [3. Checks after a deploy](#3-checks-after-a-deploy)
- [4. Scheduled jobs](#4-scheduled-jobs)
- [5. Settings in the admin panel](#5-settings-in-the-admin-panel)
- [6. Known gaps](#6-known-gaps)
- [7. One-off steps by release](#7-one-off-steps-by-release)

---

## 1. First time on a new server

### Software
- Node.js 22 (at least 20.11) and npm.
- MySQL 8.
- nginx (or another reverse proxy) with HTTPS.
- ffmpeg and ffprobe, for video uploads. Put them on `PATH`, set `FFMPEG_PATH` and `FFPROBE_PATH`, or install them later from the admin Media tools page.
- MediaMTX is only needed for live streaming, which isn't launched yet. Its config is in `deploy/mediamtx/`.

### Environment file (`.env` beside `package.json`)
Never commit it. Make each secret a different long random value, for example `openssl rand -base64 48`.

| Name | Needed | Notes |
|---|---|---|
| `DATABASE_URL` | yes | `mysql://user:password@host:3306/worldwecare`. URL-encode special characters in the password. |
| `NODE_ENV` | yes | `production`. Without it, sign-in cookies aren't marked secure. |
| `APP_URL` | yes | The public address, starting `https://`, e.g. `https://worldwecare.com`. Used in emails and redirects. |
| `USER_SESSION_SECRET` | yes | Signs member sign-ins. At least 32 characters. |
| `ADMIN_SESSION_SECRET` | yes | Same, for admins. Must differ from the member one. |
| `PAYMENTS_SECRET` | yes | Encrypts the saved Stripe keys and payout details. **Never change it after saving Stripe keys,** or they can't be read and must be entered again. If it's unset, `USER_SESSION_SECRET` is used instead. |
| `CAPTCHA_SECRET` | yes | Signs the sign-up captcha. If it's unset, `USER_SESSION_SECRET` is used instead. |
| `APPLE_TEAM_ID` | for the iOS app | Makes links open in the app (`/.well-known/apple-app-site-association`). |
| `ANDROID_CERT_SHA256` | for the Android app | Comma-separated: the EAS upload key **and** the Play app-signing key. Builds `/.well-known/assetlinks.json`. |
| `GEOCODER_CONTACT` | yes | A contact email, sent to OpenStreetMap when the map looks up place addresses. Their rules require it. |
| `GOOGLE_TRANSLATE_API_KEY` | optional | Or set the key in the admin Translations page, which wins. |
| `MAX_UPLOAD_BODY_MB` | optional | Largest upload. **Read at build time,** so rebuild after changing it. Default 2048. |
| `FFMPEG_PATH`, `FFPROBE_PATH`, `FFMPEG_HOME` | optional | See Software above. |
| `NOMINATIM_URL`, `GEOCODING_DISABLED` | optional | Use a different geocoder, or turn it off. |

Don't set `DEV_CORS_ORIGINS` on the live server.

**The server refuses to start with unsafe settings.** With `NODE_ENV=production` it stops at start-up, and prints what to fix, if `DATABASE_URL` or `APP_URL` is missing, `APP_URL` isn't https, a secret is missing, shorter than 32 characters or a development value, or the member and admin secrets are the same. Without this check, a missing secret silently fell back to a value that's in the code, and anyone could sign in as an admin.

**Changing `USER_SESSION_SECRET` signs everyone out.** If `PAYMENTS_SECRET` was never set, it also locks the saved Stripe keys, because they were encrypted with the session secret. In that case, first set `PAYMENTS_SECRET` to the **old** `USER_SESSION_SECRET` value, then change the session secret.

### Database
1. Create an empty database and a user that can create and alter tables in it.
2. `npm ci --include=dev` (the build needs Tailwind and TypeScript, which are dev packages; plain `npm ci` skips them when `NODE_ENV=production` is set in the shell)
3. `npm run db:migrate` creates every table.
4. Seed what's needed:
   ```
   npm run db:seed                         # owner admin, settings, core emails
   npm run db:seed-geo                     # countries for pickers
   npm run db:seed-payment-emails
   npm run db:seed-digest-email
   npm run db:seed-member-emails           # event cancelled/reminder, payouts, account deleted, email changed
   npm run db:seed-event-categories        # members can't submit without these
   npm run db:seed-petition-categories
   npm run db:seed-campaign-categories
   npm run db:seed-town-hero-categories
   npm run db:seed-post-categories         # gratitude categories
   ```
   Don't run the demo seeds (`seed-posts`, `seed-chat`, `seed-articles`, `seed-events`, `seed-petitions`, `seed-places`, `seed-campaigns`, `seed-town-heroes`, `seed-library`) on the live site. `seed-petitions` also creates fake users.
5. **Sign in to `/admin` straight away and change the owner's password.** The seed uses a fixed password that's in the code.

### Reverse proxy (nginx)
- HTTPS only, with HTTP redirected to HTTPS.
- Pass the visitor's real address, overwriting anything the visitor sent. Speed limits depend on it:
  ```
  proxy_set_header X-Forwarded-For $remote_addr;
  proxy_set_header X-Real-IP       $remote_addr;
  proxy_set_header Host            $host;
  proxy_set_header X-Forwarded-Proto $scheme;
  ```
  Don't use `$proxy_add_x_forwarded_for`. It keeps whatever the visitor sent first, so they could get round the limits.
- Turn off buffering for live updates (chat, messages and notifications use server-sent events): `proxy_buffering off;` and `proxy_read_timeout 1h;`.
- Allow big uploads: `client_max_body_size` at least as large as the video limit (e.g. `2100m`). Use `proxy_request_buffering off;` so videos stream straight through.
- Add security headers. The app doesn't send these itself:
  ```
  add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
  add_header X-Frame-Options "SAMEORIGIN" always;
  add_header X-Content-Type-Options "nosniff" always;
  add_header Referrer-Policy "strict-origin-when-cross-origin" always;
  ```
- **If nginx serves `/uploads` itself** (faster than going through Node), add the same headers the app would send:
  ```
  location /uploads/ {
      add_header X-Content-Type-Options "nosniff" always;
      location ~* \.svg$ {
          add_header X-Content-Type-Options "nosniff" always;
          add_header Content-Security-Policy "default-src 'none'; style-src 'unsafe-inline'; sandbox" always;
      }
  }
  ```
  Without them, an uploaded SVG could run scripts as the site.

### Files that must survive deploys
- `public/uploads/` holds every photo and video people uploaded. Keep it out of the deploy folder's clean-up, or link it to a permanent folder. **Back it up with the database.**
  - A few sample files in it are tracked by git. Never run `git clean` in the deploy folder: it would delete every member's upload.
- `.ffmpeg/`, if ffmpeg was installed from the admin panel.

### Running the app
- Build: `npm run build`. Start: `npm run start` (port 3000, or `-p <port>`).
- Keep it running with systemd or pm2, restarting on crash and on boot.
- **Run one copy only, not a cluster.** Speed limits, the video conversion queue and the settings cache are kept in memory, and running several copies breaks them. A restart resets the speed limits, which is harmless.
- Event reminders start with the server, so they need no cron job.
- Videos that were converting when the server stopped start again by themselves after a restart. A conversion that runs far too long (10 minutes, or 8 times the clip's length) is stopped and marked failed.
- **Health check:** `GET /api/public/health` answers `{"ok":true}` (200) when the site can reach the database, and 503 when it can't. Point an uptime monitor (UptimeRobot, Better Stack, or similar) at `https://<your domain>/api/public/health` so someone hears when the site goes down.

---

## 2. Every deploy

1. **Back up** the database and `public/uploads/`.
2. Get the new code: `git pull` or copy it. Keep `.env` and `public/uploads/`.
3. `npm ci --include=dev`
4. `npm run db:migrate` applies only the new database changes. **Never run `prisma db push` on the live database.**
5. `npm run build`
6. Restart the app.
7. Do any one-off steps for this release from [section 7](#7-one-off-steps-by-release).
8. Admin panel → Translations → Settings → **"Check the code"**, then **"Update the list"**, so new website text can be translated. (Same as `npm run i18n:extract -- --apply` on the server.)
9. If the mobile app's text changed: from `Mobile/`, run `npm run i18n:push-mobile` against the live API with an owner or admin login.

Optional before building: `npm test`, `npm run typecheck` and `npm run check:boundary`. None of them need the database.

---

## 3. Checks after a deploy

- `https://<your domain>/api/public/health` shows `{"ok":true}`. If the app didn't start, its log says which `.env` setting to fix.
- The website home page and `/admin` load and you can sign in.
- `npm run db:migrate` says the database is up to date.
- An image upload works. Once ffmpeg is set up, a short video upload reaches "Ready".
- Stripe settings page: "Test connection" passes.
- `npm run donations:check` lists no stuck donations. It changes nothing.
- The app log has no new repeated errors.

---

## 4. Scheduled jobs

| Job | When | Command |
|---|---|---|
| Daily digest email | every hour | `0 * * * * cd /path/to/worldwecare.com && npx tsx prisma/send-digests.ts` |
| Remove unused uploads | daily, at a quiet time | `npm run media:sweep:apply` (deletes files nothing uses, older than 24 hours) |
| Backups | daily | database dump and `public/uploads/` |

Without the hourly digest job, the digest setting in the app does nothing. Running it twice in one hour is safe.

---

## 5. Settings in the admin panel

Set these once after the first deploy. Owners only, unless noted.

- **General:** site name, support email, logo and favicon.
- **Email** (Resend):
  - API key and "from" address.
  - Verify the sending domain in Resend (SPF and DKIM records), then turn email **on**.
  - Until then, sign-up checks and password resets don't send.
- **Payments** (Stripe):
  1. Publishable key, secret key and mode (test or live).
  2. In the Stripe dashboard, add a webhook to `https://<your domain>/api/webhooks/stripe` with these events:
     - `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`
     - `charge.refunded`, `charge.refund.updated`, `refund.updated`, `refund.failed`
     - `charge.dispute.created`, `charge.dispute.updated`, `charge.dispute.funds_withdrawn`, `charge.dispute.funds_reinstated`, `charge.dispute.closed`
  3. Paste the webhook's signing secret into Payment settings.
  4. Test with test keys first. Payments made in test mode never count toward real totals or payouts.
- **Translations:** Google key, which languages are on, and whether the language picker shows.
- **Storage:** image and video size limits. Add a CDN address here if one is used.
- **Mobile push** has no admin switch. It's on unless a `push.enabled` row set to `false` exists in `platform_settings`.

---

## 6. Known gaps

Things a deploy can't fix yet. Remove each line once it's fixed in the code.

- **Receipt emails have no working link.** They read the `general.appUrl` setting, which the admin panel can't set. Until the code is fixed, add the row by hand:
  ```sql
  INSERT INTO platform_settings (`key`, `group`, `value`, updatedAt)
  VALUES ('general.appUrl', 'general', '"https://worldwecare.com"', NOW())
  ON DUPLICATE KEY UPDATE value = VALUES(value), updatedAt = NOW();
  ```
- **Live streaming isn't launched.** Leave streaming turned off in settings. MediaMTX's control API (`:9997` in `deploy/mediamtx/mediamtx.yml`) must not be reachable from the internet.
- **Expired sign-up and reset links are never cleared from the database.** That's harmless, but the table grows.

---

## 7. One-off steps by release

Newest first. Do each block once, on the first deploy that includes it.

### Release with member emails, Saved places, safer RSVPs, Help page and data download
Also in this release, nothing to set up: a Help page at `/help` (crisis lines; open to everyone, even before they confirm their email), "Download your data" in Settings (`/api/user/settings/export`, limited to 5 downloads an hour per member), stronger grey text on the website, and a sign-up tick that now also confirms the member is 18 or older.
1. `npm run db:seed-member-emails` adds three email templates: "Important notice" (an event you're going to is cancelled or is tomorrow, a payout sent or turned down), "Account deleted" and "Email address changed" (sent to the old address). Existing templates aren't touched. Without this step those emails fail quietly; everything else works.
2. Admin panel → Email templates: read the three new ones and adjust the wording if you like.
3. Translations → Settings → "Check the code", then "Update the list".

### Release with the start-up checks and health check, 5 Dec 2026
1. **Before restarting,** check `.env` against [section 1](#environment-file-env-beside-packagejson): every secret at least 32 characters, member and admin secrets different, `APP_URL` starting `https://`. Otherwise the new version won't start. If you have to change `USER_SESSION_SECRET`, read the warning under the table first.
2. Install with `npm ci --include=dev` from now on.
3. Add the uptime monitor for `/api/public/health` (section 1, Running the app).
4. Links to campaigns, petitions, gratitude, library, town heroes, saved, journal, search and settings now open the app. Nothing to do on the server: `/.well-known/apple-app-site-association` updates itself. The Android side needs a new app build.

### Release with commit `3c69ce6` (reports, My submissions, reminders, refunds), 5 Dec 2026
This is the first release that uses migrations. Earlier deploys used `prisma db push`.
1. Back up the database.
2. Check the live database matches the code from before this release (commit `578c7cf`). If it was last updated with `prisma db push` from that code, it does.
3. Run `npm run db:baseline` **once**. It marks the starting migration (`0_init`) as already done and changes no tables.
4. Run `npm run db:migrate`. It adds report details, event reminder times, and the new notification and admin-log types.
5. From now on, use only `npm run db:migrate`.
6. Translations → Settings → "Check the code", then "Update the list".
7. Stripe: make sure all 13 webhook events in [section 5](#5-settings-in-the-admin-panel) are ticked. This release relies on the refund and dispute ones.
8. nginx: if it serves `/uploads` itself, add the headers in [section 1](#reverse-proxy-nginx).

### Older one-off scripts
Only needed on a database that existed before these changes. Each one changes nothing unless given `--apply`.
- If the database still has `fanbase` tables, run `prisma/rename-fanbase-to-library.sql` in MySQL **before** `npm run db:migrate`.
- `npm run reports:check`, then `npm run reports:fix` if it finds duplicates. Run it **after** `npm run db:migrate`. It fills in keys on open reports and closes duplicate ones.
- `npm run heroes:check`, then `npm run heroes:fix` if it finds any. This gives a category to town heroes that have none.
