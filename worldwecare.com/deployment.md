# Deploying the World We Care backend

The checklist for the backend (the Next.js app in `worldwecare.com/`) on the live server. It serves the website, the admin panel and the API the mobile app uses.

**Keep this file current.** Any change that needs a step on the server, such as a new setting, job, migration or one-off script, gets a line here in the same commit. When a "still to do" item is done, move it out of that list.

- [0. Where things stand](#0-where-things-stand)
- [1. The live server](#1-the-live-server)
- [2. Every deploy](#2-every-deploy)
- [3. Checks after a deploy](#3-checks-after-a-deploy)
- [4. Scheduled jobs](#4-scheduled-jobs)
- [5. Live streaming (MediaMTX)](#5-live-streaming-mediamtx)
- [6. Settings in the admin panel](#6-settings-in-the-admin-panel)
- [7. Known gaps](#7-known-gaps)
- [8. Setting up a brand-new server](#8-setting-up-a-brand-new-server)
- [9. Release history](#9-release-history)

---

## 0. Where things stand

### Next deploy
The live server is on `e01e6e9`. This deploy brings everything after it: learning material, content warnings, the activity monitor, Inspired/Inspirers, Groups, Education complete, the Live page rows and the new Cavalry pages. Release notes for the team are in [section 9](#9-release-history).

Nothing to add to `.env`. No `npm ci` (package-lock.json is unchanged). No cron, MediaMTX or admin-setting changes.

On the server:
```
grep -n client_max_body_size /etc/nginx/sites-enabled/*   # must be 520m or more (lesson videos up to 500 MB)
df -h /var/www                                            # lesson videos go to storage/private and into the daily backup: leave room
/root/wwc-backup.sh
cd /var/www/worldwecare.com
git fetch origin && git merge --ff-only origin/master
cd worldwecare.com
npm run db:migrate                    # 20 migrations, all additive (list below)
npm run db:seed-group-categories      # the 13 group categories; safe to repeat
npm run db:seed-payment-emails        # adds the course payment receipt email; safe to repeat
npm run db:seed-notification-emails   # adds the activity and announcement emails; safe to repeat
npm run build
pm2 restart world --update-env && pm2 save
curl -s https://worldwecare.com/api/public/health    # must print {"ok":true}
npm run i18n:extract -- --apply       # website text
```

On your computer, from `Mobile/` (the address must be given, otherwise it pushes to your local server):
```
WWC_API_URL=https://worldwecare.com WWC_ADMIN_EMAIL=<owner email> WWC_ADMIN_PASSWORD=<password> npm run i18n:push-mobile
```

If `client_max_body_size` is smaller than 520m: set it to `520m` in the site's nginx file, then `nginx -t && systemctl reload nginx`.

Then:
1. Admin → Translations: translate the new and changed keys. Until then other languages show English.
2. Open `/cavalry`, `/cavalry/rescue`, `/cavalry/responders` and `/live`. Open `/groups` and one group. Admin → Groups → Categories must list 13. Admin → Settings → Email templates must list the activity and announcement emails.
3. Try one class broadcast with recording (the server's network differs from a local test): a teacher links a broadcast to a class, goes live, an enrolled student watches, then plays the recording from the class page.
4. Upload one short lesson video to a course (Materials → Lesson video), wait for it to finish converting, and play it as an enrolled student.
5. Only now build and release the phone app (`production` profile). Its new Cavalry, Groups and Education screens need this backend. Older app builds keep working, except **sign-up**: it now needs a date of birth, which older builds don't send, so new members must use the website or the new app build.

`npm run db:migrate` must list exactly these: `20261225000000_course_materials`, `20261226000000_content_warnings`, `20261227000000_activity_monitor`, `20261228000000_groups` to `20261228000004_group_admin` (five), `20261229000000_education_complete`, `20261230000000_classes_safety_notice`, `20261231000000_responder_availability`, `20261231000001_cavalry_live_types`, `20261231000002_cavalry_alerts_policy`, `20261231000003_verification_updates`, `20261231000004_refund_reason`, `20261231000005_signup_birth_date`, `20261231000006_admin_teams`, `20261231000007_rating_average`, `20261231000008_education_flexible`, `20261231000009_community_privacy`.

Checked on 15 Dec: a copy of the database at `e01e6e9` took all 12 migrations in order, and the result matched the schema exactly. The group seed ran twice without errors. Typecheck, unit tests and the client-boundary check pass, and both translation extracts run clean.

### Live now
Last updated **13 Dec 2026**. Live code: master `e01e6e9` (every module from the new-requirements document).

### Done on the server
- Latest code deployed and built. All three database migrations are recorded, so `npm run db:migrate` reports "up to date".
- Email templates: all present, including the three member emails from the last release.
- Report counts fixed (`reports:fix`), town heroes checked, `general.appUrl` set, translation list updated.
- nginx: real visitor address, security headers, SVG protection on uploads.
- `NODE_ENV=production` in `.env`.
- Scheduled jobs: hourly digest, daily upload clean-up, daily backup.
- Live streaming: MediaMTX v1.22.1 on this server, at `https://stream.2-25-118-85.sslip.io`, and the admin settings point at it. "Test connection" passes. (Before this, the settings pointed at `stream.dazzlingdish.com`, another project's server.)
- Firewall (ufw) on: only 22, 80, 443 and 8189 (UDP and TCP) are open. Port 3000 is no longer reachable from outside.
- phpMyAdmin removed from the public site.
- Database checked: schema up to date, no table errors, MySQL reachable only from the server itself, the app's login limited to its own database. No seed files need running; every needed seed is in (see [section 8](#8-setting-up-a-brand-new-server) for a new database only).
- Checked from outside on 8 Dec: health check OK, the stream address answers over HTTPS, unknown streams are refused (MediaMTX asks the site for permission), broadcasting accepts requests from `https://worldwecare.com`, port 8189 open, internal ports 8888, 8889 and 9997 closed.

**Deployed on 13 Dec 2026:** master `e01e6e9`. `DOCUMENTS_SECRET` was added to `.env` (the old `.env` is kept as `/root/backups/env-before-modules-*`). `npm run db:migrate` applied all the new migrations, and the website's translation list was updated. Health check OK. Tell the team what changed for them (see the 13 Dec releases in [section 9](#9-release-history)).

**Fixed the same day:** since the 10 Dec move to a git clone, nginx, the backup and both cron jobs still used the old copy in the repository root (`/var/www/worldwecare.com/public/uploads` and the 7 Dec code there). All four now use the app folder `/var/www/worldwecare.com/worldwecare.com`. Nothing was lost: both upload folders were identical. The old copies of the config are in `/root/backups/*-before-subfolder`.

The September version's folder was deleted on 7 Dec; its code is still in `/root/backups/code-20261207-1802.tar.gz`.

### Still to do (none of it on the Hostinger server)

**In the browser, for whoever runs the site:**

| # | What | Where | How | Time |
|---|---|---|---|---|
| 1 | **Set the Stripe webhook secret.** Without it, donations can't be confirmed. Most important if real donations are taken. | Stripe dashboard + Admin → Payments | [Section 6](#6-settings-in-the-admin-panel), Payments, steps 2 and 3. Then run "Test connection". | 10 min |
| 2 | **Try a live broadcast** | website | Live → Go live → create a stream → allow camera and mic → Go live. Watch it from another browser or a phone: picture and sound within a few seconds, chat works. End it. If it connects but shows no video, check `journalctl -u mediamtx -f` on the server. | 5 min |
| 3 | Try it as a member: sign in, upload an image and a short video (it should reach "Ready") | website | [Section 3](#3-checks-after-a-deploy). | 5 min |
| 4 | Read the three new email templates ("Important notice", "Account deleted", "Email address changed") and adjust the wording if you like | Admin → Email templates | | 5 min |
| 5 | Uptime monitor, so someone hears when the site goes down | UptimeRobot (free) or similar | Monitor `https://worldwecare.com/api/public/health`; it must answer `{"ok":true}`. | 5 min |
| 6 | Keep a copy of the backups off the server. The daily backups sit on the same VPS, so losing the VPS loses them too. | your computer, or hPanel | Every week or so, download the latest `db-worldwecare-*.sql.gz` from `/root/backups`, or turn on Hostinger's VPS backups in hPanel. | 5 min a week |

**In the code:**

| # | What | Where | How |
|---|---|---|---|
| 7 | MediaMTX Control API accepts requests without its password | `src/app/api/mediamtx/auth/route.ts` and `deploy/mediamtx/mediamtx.yml` | [Section 7](#7-known-gaps). Low risk today: the API only listens on 127.0.0.1. |
| 8 | Phone app build, so members can broadcast from the phone | `Mobile/` | EAS `preview` or `production` build. Until then the app sends broadcasters to the website. |

**Optional, needs someone else:**

| # | What | Who | How |
|---|---|---|---|
| 9 | Use `stream.worldwecare.com` instead of the sslip.io address | whoever owns the Cloudflare account for worldwecare.com | Add the DNS record ([section 5](#5-live-streaming-mediamtx), step 1), then redo steps 6, 8 and 9 on the server. Visitors never see the stream address, so this is cosmetic. |

---

## 1. The live server

| | |
|---|---|
| Server | Hostinger VPS `srv1929956`, IP **2.25.118.85**, Ubuntu 24.04 |
| App folder | `/var/www/worldwecare.com/worldwecare.com`. `/var/www/worldwecare.com` is a git clone of the whole repository; the website is its `worldwecare.com/` subfolder. The other files in the clone's root are an old copy from 7 Dec, unused. |
| Process | pm2 app **`world`** (`npm start`, port 3000) |
| Database | MySQL 8, database `worldwecare`, on the same server |
| nginx site | `/etc/nginx/sites-available/worldwecare.com` |
| Uploads | `/var/www/worldwecare.com/worldwecare.com/public/uploads/`, served by nginx directly |
| Backups | `/root/backups/` (daily, kept 7 days) |
| Domain | Registered at GoDaddy. **DNS is on Cloudflare**, so DNS records are added there, not in Hostinger. |
| Software | Node 24, npm 11, MySQL 8.0, nginx 1.24, ffmpeg, MediaMTX 1.22.1 |

The other two Hostinger VPSes (`srv1719903` 187.124.116.13 and `srv1677735` 145.223.74.175) run a different project, dazzlingdish. Nothing for World We Care runs on them.

### Environment file (`.env` in the app folder)
Never commit it. Each secret is a different long random value (`openssl rand -base64 48`).

| Name | Needed | Notes |
|---|---|---|
| `DATABASE_URL` | yes | `mysql://user:password@host:3306/worldwecare`. URL-encode special characters in the password. |
| `NODE_ENV` | yes | `production`. Without it, sign-in cookies aren't marked secure. |
| `APP_URL` | yes | `https://worldwecare.com`. Used in emails and redirects. |
| `USER_SESSION_SECRET` | yes | Signs member sign-ins. At least 32 characters. |
| `ADMIN_SESSION_SECRET` | yes | Same, for admins. Must differ from the member one. |
| `PAYMENTS_SECRET` | yes | Encrypts the saved Stripe keys and payout details. **Never change it after saving Stripe keys.** |
| `CAPTCHA_SECRET` | optional | Signs the sign-up captcha. Falls back to `USER_SESSION_SECRET`. |
| `DOCUMENTS_SECRET` | strongly advised | Encrypts members' verification documents (ID, certificates). Falls back to `USER_SESSION_SECRET`. At least 32 random characters. **Set it before the first real document and never change it:** changing it, or the session secret it falls back to, makes the stored documents unreadable. |
| `PRIVATE_STORAGE_DIR` | optional | Where the encrypted documents are kept. Default `storage/private` inside the app folder. Must not be under `public/`. |
| `GEOCODER_CONTACT` | yes | A contact email sent to OpenStreetMap, as their rules require. |
| `APPLE_TEAM_ID` | for the iOS app | Makes links open in the app. |
| `ANDROID_CERT_SHA256` | for the Android app | Comma-separated: the EAS upload key **and** the Play app-signing key. |
| `GOOGLE_TRANSLATE_API_KEY` | optional | The key in the admin Translations page wins. |
| `MAX_UPLOAD_BODY_MB` | optional | Largest upload. **Read at build time,** so rebuild after changing it. Default 2048. |
| `FFMPEG_PATH`, `FFPROBE_PATH`, `FFMPEG_HOME` | optional | ffmpeg is on `PATH` on the live server. |
| `NOMINATIM_URL`, `GEOCODING_DISABLED` | optional | Another geocoder, or none. |

Don't set `DEV_CORS_ORIGINS` on the live server.

**The app refuses to start with unsafe settings.** With `NODE_ENV=production` it stops and prints what to fix if `DATABASE_URL` or `APP_URL` is missing, `APP_URL` isn't https, a secret is missing or shorter than 32 characters, or the member and admin secrets are the same.

**Changing `USER_SESSION_SECRET` signs everyone out.** If `PAYMENTS_SECRET` was never set, it also locks the saved Stripe keys. In that case set `PAYMENTS_SECRET` to the **old** session secret first.

### nginx (already set up this way on the live server)
- HTTPS only; HTTP redirects to HTTPS.
- The visitor's real address, overwriting anything they sent (speed limits depend on it): `proxy_set_header X-Forwarded-For $remote_addr;`. Never `$proxy_add_x_forwarded_for`.
- No buffering, for live updates: `proxy_buffering off;`, `proxy_read_timeout 3600s;`, `proxy_request_buffering off;`.
- `client_max_body_size` at least the video limit.
- Security headers (HSTS, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`) on the site **and repeated inside `location /uploads/`**, because a location with its own `add_header` doesn't inherit them.
- phpMyAdmin isn't served (removed 7 Dec 2026; the old config is in `/root/backups/nginx-worldwecare.com.*-before-pma`). Use the `mysql` command line on the server.
- Firewall (ufw): only 22, 80, 443 and 8189 (UDP and TCP) are open. The app's port 3000 is reachable only through nginx.
- `/uploads/` is served from disk by nginx, with `nosniff`, and `.svg` files get `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox`, so an uploaded SVG can't run scripts as the site.

### Rules for the app
- **Run one copy only, not a cluster.** Speed limits, the video queue and the settings cache are kept in memory.
- `public/uploads/` holds every member's photos and videos. It's not in git. **Never delete it, and never run `git clean` in the app folder.**
- `storage/private/` (or `PRIVATE_STORAGE_DIR`) holds members' encrypted verification documents. Same rules: not in git, never delete it, and it is in the daily backup (with the database and `public/uploads/`).
- Event reminders, restarting interrupted video conversions and closing abandoned live streams all run inside the app. No cron needed for them.
- Health check: `GET /api/public/health` answers `{"ok":true}` when the site can reach the database, and 503 when it can't.

---

## 2. Every deploy

The server folder is a git clone, so a deploy is a pull and a rebuild. Always work in the `worldwecare.com/` subfolder: building in the clone's root fails, because it holds an old copy of the code.

On the server:
```
/root/wwc-backup.sh                                   # 1. back up first
cd /var/www/worldwecare.com
git fetch origin && git merge --ff-only origin/master # 2. new code (never git clean: uploads aren't in git)
cd worldwecare.com
npm ci --include=dev                                  # 3. only if package-lock.json changed
npm run db:migrate                                    # 4. new database changes only
npm run build                                         # 5. also runs prisma generate
pm2 restart world --update-env && pm2 save
curl -s https://worldwecare.com/api/public/health     # 6. must print {"ok":true}
```

The site keeps running during the build, but pages can fail for the minute or two it takes, until the restart. If the build fails, fix it and build again before restarting.

Then:
1. Do any one-off steps for the release in [section 9](#9-release-history).
2. Translations: `npm run i18n:extract -- --apply` in the app folder, or Admin → Translations → Settings → "Check the code", then "Update the list". Removed keys are only reported, never deleted, unless you add `--prune`.
3. If the mobile app's text changed: from `Mobile/`, run `npm run i18n:push-mobile` against the live API with an owner or admin login.

Notes:
- **Never run `prisma db push` on the live database.** Only `npm run db:migrate`.
- npm 11 on the server skips packages' install scripts. That's fine: `npm run build` runs `prisma generate` itself.
- To go back to an earlier version: `git checkout <commit>` in the clone, then `npm run build` and `pm2 restart world`. Database migrations aren't undone by this. Restore from `/root/backups` if a migration has to be reversed.
- Optional before building: `npm test`, `npm run typecheck`, `npm run check:boundary`. None of them need the database.

---

## 3. Checks after a deploy

- `https://worldwecare.com/api/public/health` shows `{"ok":true}`. If the app didn't start, `pm2 logs world` says which `.env` setting to fix.
- The home page and `/admin` load, and you can sign in.
- `npm run db:migrate` says the database is up to date.
- An image upload works, and a short video upload reaches "Ready".
- Admin → Payments: "Test connection" passes.
- `npm run donations:check` lists no stuck donations and shows the webhook secret as set. It changes nothing.
- If live streaming is on: Admin → Settings → Live streaming → "Test connection" passes.
- `pm2 logs world` has no new repeated errors.

---

## 4. Scheduled jobs

Installed in root's crontab (`crontab -l`):

| Job | When | Command | Log |
|---|---|---|---|
| Daily digest email | every hour | `npx tsx prisma/send-digests.ts` | `/var/log/worldwecare-digest.log` |
| Remove unused uploads (older than 24 hours, used by nothing) | daily 03:30 | `npm run -s media:sweep:apply` | `/var/log/worldwecare-sweep.log` |
| Backup: database dump and `public/uploads/`, kept 7 days | daily 02:00 | `/root/wwc-backup.sh` | `/var/log/worldwecare-backup.log` |

Both app jobs run with `cd /var/www/worldwecare.com/worldwecare.com`.

The website process also runs its own timers (nothing to install): class and event reminders, ending stale broadcasts, and once a day the data clean-up in `src/lib/retention.ts` (ID documents 90 days after a rejection or withdrawal, used email links after 30 days, read notifications and the email log after 180 days, account activity after a year). It logs `[retention] removed …` in `pm2 logs world` when it deletes something. The backup also covers `storage/private/` once it exists. The backup script logs in to MySQL with `/root/.wwc-db.cnf` (root-only). If the database password changes, update that file too.

The backups are on the same server. Copy them somewhere else now and then; a server failure would take them with it.

---

## 5. Live streaming (MediaMTX)

Members broadcast from the website or the phone app; viewers watch through MediaMTX, which runs beside the app on the same server. The files are in `deploy/mediamtx/`: `mediamtx.yml`, `mediamtx.service` and `nginx-stream.conf`.

**Status:** steps 1 to 11 are done (7 Dec 2026), using `stream.2-25-118-85.sslip.io`. Step 12, a real test broadcast, is still to do.

1. **Stream address.** ✅ In use: **`stream.2-25-118-85.sslip.io`**. It always points to 2.25.118.85 without any DNS record, and its HTTPS certificate renews automatically. Visitors never see it; the player uses it behind the scenes.
   To move to **`stream.worldwecare.com`** later: in **Cloudflare** → worldwecare.com → DNS, add an `A` record `stream` → `2.25.118.85`, set to **DNS only** (grey cloud), because the video needs a direct connection to the server. This needs whoever owns the Cloudflare account. Then redo steps 6, 8 and 9 with the new name.

   Below, `STREAM_HOST` means the stream address.
2. **Install MediaMTX.** ✅ v1.22.1 in `/usr/local/bin/mediamtx`.
3. **User and folders.** ✅ User `mediamtx`, config `/etc/mediamtx/mediamtx.yml`, recordings `/var/lib/mediamtx/recordings`. If you copy the config from Windows again, run `sed -i 's/\r$//' /etc/mediamtx/mediamtx.yml` first; Windows line endings stop the edits below from matching.
4. **Config.** ✅ Control API password set: it's in `/root/wwc-mediamtx/api-password.txt` on the server and goes in the admin panel in step 9. `webrtcAdditionalHosts: ["2.25.118.85"]`. `moq: no` (MediaMTX 1.22 turns MoQ on by default, on public ports 8892 and 8893). `recordDeleteAfter: 168h` (7 days) is only the starting value: the site keeps it equal to "Keep recordings for" (step 9) by itself.
5. **Service.** ✅ systemd `mediamtx`, enabled and running. Check with `systemctl status mediamtx` and `journalctl -u mediamtx -n 50`.
6. **nginx.** ✅ Site `/etc/nginx/sites-available/stream.2-25-118-85.sslip.io`. To redo it for another name:
   ```
   cp deploy/mediamtx/nginx-stream.conf /etc/nginx/sites-available/STREAM_HOST
   sed -i 's/\r$//; s/stream\.worldwecare\.com/STREAM_HOST/g' /etc/nginx/sites-available/STREAM_HOST
   ```
   Then uncomment the two `ssl_certificate` lines in it. For `stream.worldwecare.com`, first get the certificate with `certbot certonly --nginx -d stream.worldwecare.com`. Then:
   ```
   ln -s /etc/nginx/sites-available/STREAM_HOST /etc/nginx/sites-enabled/
   nginx -t && systemctl reload nginx
   ```
7. **Firewall.** ✅ ufw allows **8189, UDP and TCP** (the video goes there directly, not through nginx). If hPanel → VPS → Security → Firewall ever gets rules, allow it there too. Keep 8888, 8889, 9996 and 9997 closed: they listen on 127.0.0.1 only.
8. **Check.** ✅ `curl -s -o /dev/null -w "%{http_code}\n" https://STREAM_HOST/` prints `404` (MediaMTX answering, nothing live). `502` means MediaMTX isn't running.
9. **Admin panel → Settings → Live streaming.** ✅ Set to these values:
   | Field | Value |
   |---|---|
   | Public URL | `https://STREAM_HOST` |
   | Path prefix | `live/` (must match the `paths:` entry in `mediamtx.yml`) |
   | Control API URL | `http://127.0.0.1:9997` |
   | Control API user | `wwc-api` |
   | Control API password | from `/root/wwc-mediamtx/api-password.txt` |
   | Playback URL | `https://STREAM_HOST/playback` |
   | Media server IPs | `2.25.118.85` |
   | Maximum length, Streams at once, Maximum height, Default visibility, Require a verified email, Record every broadcast, Keep recordings for | as you like. "Keep recordings for" applies to the streaming server by itself; 0 keeps recordings forever. |

   Press **Test connection**. It must pass before you switch streaming on. (It passes: host, Control API and path prefix.)
10. **Admin → Live → Categories.** ✅ 9 categories already exist. Members can't create a stream without at least one.
11. Switch **Live streaming** on and save. ✅ On.
12. **Try it.** ⏳ Still to do. On the website: Live → Go live → create a stream → allow camera and mic → Go live. Open the stream's page in another browser or on a phone, check you see and hear it within a few seconds and that chat works, then end the broadcast.

If a broadcast connects but never shows video, it's almost always port 8189 blocked or `webrtcAdditionalHosts` missing the public IP. `journalctl -u mediamtx -f` and `pm2 logs world` (`[mediamtx-auth] deny …` lines) show why a stream was refused.

**Phone app:** watching works in every build. Broadcasting from the phone needs a new app build (EAS `preview` or `production`), because the camera streaming part is native code that Expo Go doesn't have. Until then, the app offers to open the broadcaster on the website.

---

## 6. Settings in the admin panel

Owners only, unless noted.

- **General:** site name, support email, logo and favicon.
- **Email** (Resend): API key and "from" address. Verify the sending domain in Resend (SPF and DKIM records; DNS is on Cloudflare), then turn email **on**. Until then, sign-up checks and password resets don't send.
- **Payments** (Stripe): ⏳ *webhook secret not set yet.*
  1. Publishable key, secret key and mode (test or live).
  2. In the Stripe dashboard, add a webhook to `https://worldwecare.com/api/webhooks/stripe` with these events:
     - `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`
     - `charge.refunded`, `charge.refund.updated`, `refund.updated`, `refund.failed`
     - `charge.dispute.created`, `charge.dispute.updated`, `charge.dispute.funds_withdrawn`, `charge.dispute.funds_reinstated`, `charge.dispute.closed`
  3. Paste the webhook's signing secret into Payment settings.
  4. Test with test keys first. Test-mode payments never count toward real totals or payouts.
- **Email templates:** ⏳ read the three new ones (see [section 0](#0-where-things-stand)).
- **Translations:** Google key, which languages are on, and whether the language picker shows.
- **Storage:** image and video size limits, and a CDN address if one is used.
- **Live streaming:** ✅ set ([section 5](#5-live-streaming-mediamtx), step 9).
- **Mobile push** has no admin switch. It's on unless a `push.enabled` row set to `false` exists in `platform_settings`.

---

## 7. Known gaps

Things a deploy can't fix yet. Remove each line once it's fixed in the code.

- **The MediaMTX Control API doesn't check its password.** With `authMethod: http`, MediaMTX ignores `authInternalUsers`, and `authHTTPExclude: [api]` lets every API request through. It listens on 127.0.0.1 only, so the internet can't reach it, but any program on the server can. Fix in code: let `/api/mediamtx/auth` accept `action: api` when the request carries the Control API user and password, and remove `api` from `authHTTPExclude`.
- **Receipt emails read `general.appUrl`, which the admin panel can't set.** It's set on the live server (7 Dec 2026). On a new database, add it by hand:
  ```sql
  INSERT INTO platform_settings (`key`, `group`, `value`, updatedAt)
  VALUES ('general.appUrl', 'general', '"https://worldwecare.com"', NOW())
  ON DUPLICATE KEY UPDATE value = VALUES(value), updatedAt = NOW();
  ```
- **Expired sign-up and reset links are never cleared from the database.** Harmless, but the table grows.
- **Email confirmation and password reset are on standby (9 Dec 2026)** until the client approves email.
  - New accounts are marked confirmed when they sign up, and no confirmation email is sent. See `src/app/api/user/auth/signup/route.ts`, the lines marked `ON STANDBY`.
  - The app's "Forgot password?" link is commented out in `Mobile/src/app/(auth)/login.tsx`. The website's reset pages are unchanged.
  - To turn email back on:
    1. Set up Resend (section 6).
    2. In the signup route, remove `emailVerifiedAt` and the `setVerifiedCookie` call, then restore the commented-out email block and its two imports.
    3. Uncomment the app link.
  - Accounts created during standby stay confirmed without ever having confirmed their address.

---

## 8. Setting up a brand-new server

Only if the site ever moves. Follow [section 1](#1-the-live-server) for software, `.env` and nginx, then:

1. Create an empty MySQL database and a user that can create and alter tables in it.
2. `npm ci --include=dev`, then `npm run db:migrate` (creates every table).
3. Seed what's needed:
   ```
   npm run db:seed                         # owner admin, settings, core emails
   npm run db:seed-geo                     # countries for pickers
   npm run db:seed-payment-emails
   npm run db:seed-digest-email
   npm run db:seed-member-emails
   npm run db:seed-event-categories
   npm run db:seed-petition-categories
   npm run db:seed-campaign-categories
   npm run db:seed-town-hero-categories
   npm run db:seed-post-categories
   npm run db:seed-live-categories
   ```
   Never run the demo seeds (`seed-posts`, `seed-chat`, `seed-articles`, `seed-events`, `seed-petitions`, `seed-places`, `seed-campaigns`, `seed-town-heroes`, `seed-library`) on the live site. `seed-petitions` also creates fake users.
4. **Sign in to `/admin` straight away and change the owner's password.** The seed uses a fixed password that's in the code.
5. Build, start with pm2 as `world`, then add the cron jobs ([section 4](#4-scheduled-jobs)), MediaMTX ([section 5](#5-live-streaming-mediamtx)), the admin settings ([section 6](#6-settings-in-the-admin-panel)) and `general.appUrl` ([section 7](#7-known-gaps)).

To move the existing site instead, restore the latest database dump and uploads archive from `/root/backups` rather than seeding.

---

## 9. Release history

Newest first. Each block lists the one-off steps for that release.

### Fixes from the requirements audit (not deployed yet)
Steps: in [Next deploy](#next-deploy). Each part below adds only what the team needs to know.

**Privacy and anonymity**
- Anonymous comments on articles no longer reveal their author in the page.
- On the website, new posts start anonymous when Settings → "Post anonymously by default" is on, as in the app.
- When a reported post is edited or deleted, the report keeps its words but no longer names the author.
- Commenting under your own anonymous confession starts with "Comment anonymously" ticked.
- Blocking the author of an anonymous confession no longer records who they are in the admin log.
- A reported confession or comment its author deleted can still be blocked: **Block the author** is on its report card (website and app admin).
- The places screen and the privacy page now say the "Near me" position is sent to sort the list, and not saved.

**Live streaming and Cavalry safety**
- **Reported broadcasts** now reach the Live Streaming Moderator, Rescue Admin and First Responders Admin: Live → Reported broadcasts, and Cavalry → Reported broadcasts (website), or the "Reported broadcasts" tile (app admin). They see broadcast and live-chat reports only. The alert goes only to admins who can open them.
- **Banning or suspending a member ends their live broadcast.** Suspending a verification, or asking for more information, ends broadcasts in categories that needed it and removes the member from Cavalry chat rooms (moderators stay). A responder whose verification lapses can no longer post on incidents they were accepted on.
- **Ending a broadcast:** the broadcaster is now told, with the reason. The admin chooses whether to remove its recording too (yes for a prohibited broadcast). Ended broadcasts with a recording have **Remove recording**. If the streaming server doesn't confirm the broadcaster was cut off, the admin is told. Removing a reported broadcast from the report queue also removes its recording.
- **"Keep recordings for" now really applies.** Before, the streaming server deleted every finished broadcast's recording after 7 days, whatever the setting said. The site now keeps the server in step with the setting by itself (within a minute, or at once when an admin saves it), and **0 keeps recordings forever**. Recordings already deleted don't come back.
- Broadcast history is no longer cut at 50: **Show older** (website) and pages (app), once a status is picked.
- **Urgent alerts:** a new High or Critical incident alerts the First Responders admins and the verified first responders in the same country; a new High or Critical help request alerts the Rescue admins and the verified organisations in that country. Country only, never a location; members can mute them under Notifications → Cavalry.
- **Cavalry participation and safety policy** at `/cavalry/policy`, marked as a draft for Robert's lawyer. Members accept it once before volunteering, responding to an incident or going live in a Cavalry category (asking for help and reporting are never blocked). When the lawyer's text is in, update the page; if what members agree to changes, raise `POLICY_UPDATED_AT` in `src/lib/cavalry-policy.ts` so everyone is asked again.
- Offers to volunteer stop once the number asked for is accepted.
- The responder list puts available responders first from the whole list, and hides suspended accounts.
- Cavalry request lists can be filtered by **country** (website and app). Admin → Cavalry has a **Completed** filter (resolved only) next to "Resolved or closed".
- **Donate** on each verified organisation's card (website and app), shown once payments are on.
- On the website, a new category put in Rescue or First Responders starts with that section's rules (as in the app). Renaming a Rescue or First Responders category no longer changes its address, so the Cavalry pages keep working; ordinary categories behave as before.
- Category emojis such as 🌪️, 🛡️ and ⚖️ are no longer cut when a category is saved.
- Links to the Rescue and First Responders pages open in the app.

**Classes, courses and verification**
- **Verified members can now update their verification** (for example a teacher adding a background check to teach children, or a responder with a new qualification). They stay verified while the team reviews it. It appears under Verifications → Waiting, marked "Update to review", showing only what changed and the new documents. **Approve the update** applies it (new rights start at once); **Turn down the update** discards it, with a reason. Name, date of birth and country can't change this way.
- A class broadcast set up ahead of its class is no longer ended before the class.
- A class can only be recorded if it was marked recorded beforehand (which asks learners to agree). Learners get the real meeting link and the class broadcast through **Join**, which checks the time, records attendance and asks for consent.
- A moved class gets its reminders again, and the notice gives the new time; a change of length or joining link is announced too. Archived courses still send notices and reminders to their students.
- **A teacher whose verification is suspended or under question** loses access to their students' details, materials and classes, and their students are told the course is paused.
- **A published course changed to include children or teenagers goes back to review** and pauses until approved. Other edits to live courses stay up, but the Education team is told what changed. If an approved update removes a teacher's clearance to work with children, their courses for young people pause for review.
- Completion is "Completed" only if the learner attended at least half the classes; otherwise "Ended, not completed".
- One broadcast used for two courses lets both courses' students in. Average attendance can no longer go over 100%.
- A child a teacher removed stays removed even if the parent deletes and re-adds the child's profile.
- The website can add a 17-year-old whose birthday hasn't come yet this year (as the app could).

**Payments** (none of this has been tried with real Stripe: do one test-mode purchase, donation and refund before going live)
- **Payments can't be switched on** without both the Stripe secret key and the webhook signing secret.
- **Commission:** Admin → Settings → Payouts has "Commission on course sales" and "Commission on donations", both 0% until Robert decides. They're taken when a payment comes in; the withdrawal fee is separate.
- **Refunds:** Donations → Refund asks for a reason (the payer is told) and can refund part of a payment. A full refund of a course payment ends the place; a partial one keeps it. A refund that fails, or a dispute that is won, gives the place back; a dispute ends it. Refunds made in the Stripe dashboard are handled the same way.
- **Course taken down** by the Education team: everyone who paid is refunded automatically; Finance is told about any refund Stripe refuses.
- **Paid but not enrolled** (a child's profile deleted mid-payment, or the same place paid twice): Finance is alerted and the payment shows **No place yet: Enrol** in Donations; enrol them by hand or refund. The buyer is told. Only one checkout per place can be open at a time, and course checkouts expire after 30 minutes.
- Donations admin: filter by **course payments / donations**, pages beyond 50, search by our own payment reference (support tickets' "Open the payment" link now works).
- Payouts: finished ones are listed newest first and paged; Finance gets a notification for each new withdrawal request.
- Members: a **receipt page** for every payment (Donations → Receipt, printable), "Ask for a refund" on receipts and course payment history (opens a payment ticket for Finance), course receipts and notices say "payment", not "donation". Refund amounts shown to payers and teachers' per-course earnings are now correct. Disputed money no longer counts as credited in the finance reports.
- A teacher with students who paid for places can't delete their account until support has refunded them.
- The red "webhook" warning in Donations only appears for payments still pending after Stripe's 24-hour expiry.

**Accounts and security**
- **Banned or suspended members:** after the right password they see why, and an appeal form, instead of being signed in. The appeal arrives as a support ticket (kind Appeal, "Open the account" goes to the member's page) for Support and member admins; the member reads the reply by signing in again. A wrong password never reveals that an account is banned.
- **Sign-up asks for a date of birth** and refuses under-18s, pointing them to a parent account (Education → Family). It's stored only to check age, never shown. Existing members aren't asked.
- Email links (password reset, confirm email) are stored scrambled. **Links sent before this deploy stop working**; members just ask for a new one.
- Confirming a new email address signs the account out on every other device.
- Open chat, message and live-comment connections now drop within 30 seconds of a ban, suspension, password change or removal from the room.
- Admin → member → Send email can no longer replace the links or the site name in a template.
- Profile pictures, post and gallery photos, chat and message pictures must be uploaded here; links to pictures on other sites are refused.
- An admin can only delete another member's lesson video with community post rights. Support staff only see the ticket kinds their role covers. The admin dashboard only shows sign-ups, posts and reports to admins whose role covers them.
- Chat: editing, reacting to and reporting messages, and translating them, now check the member can still use the room.
- Every page tells browsers not to show it inside other sites (clickjacking protection).
- **ID documents are deleted 90 days** after an application is turned down, withdrawn or left unsent (kept while approved or under review). The Privacy page lists all the retention periods and was updated with this and the date of birth; Terms mention the age rule and appeals.

**Admin roles and the audit log**
- New permission **Suspend members** (suspend only; banning and deactivating still need "Manage members"). The First Responders, Education and Confession moderator roles have it, so they can suspend from the member's page or, for confessions, straight from the report card.
- **Complaints go to the right team.** Finance sees payment disputes, Education course complaints and appeals, community moderators post and account complaints, confession moderators confession appeals, Rescue and First Responders safety complaints, the Live moderator streaming appeals. Support still sees everything.
- **Escalation:** on a ticket, Support picks a team, adds a note and presses **Escalate**; that team is notified and sees the ticket until it presses **Hand back to support**. Both steps are written in the ticket as staff notes.
- **Live categories:** the Rescue and First Responders admins can now add and edit the live categories of their own section (Admin → Cavalry → Live categories; app admin tile).
- **Every admin change is now in the audit log** (articles, events, campaigns, places, categories, settings and the rest), shown as "Created article", "Edited place" and so on, with who did it.
- **Confession reports** show the author's history (removed confessions and comments, upheld reports, past blocks and suspensions) and mark repeat offenders.
- **Statistics** (Admin → Statistics, and a tile in the app admin): members, community, confessions, Rescue, First Responders, live, education, money and support for a chosen period, each admin seeing only the areas their role covers. **Download CSV** for a spreadsheet.

**Website and app working the same**
- **Groups on the website:** browse, start a group, the group page (join, chat, missions, petitions up for a vote, backed petitions), members and removing members, as in the app. Group notifications now open these pages. "Start a mission" from a group opens the campaign form as a mission (when, where, responders needed); a mission's page has **I'll respond**. Petitions have **Ask a group** and list the groups that back them. A group's cover must be uploaded here.
- **App admin: Groups review and Group categories** (tiles under Community and Taxonomies, and a "Needs review" card with the waiting count).
- **Room join requests on the website:** in rooms where people wait to be let in, moderators see "3 people are asking to join" under the room's name, with **Let in** and **Decline**.
- **Shared petitions and campaigns show as cards in website chat** (they were blank bubbles), with **Vote** on a group's open vote.
- **Photos in chat messages are visible to moderators** in the room's messages and in reported messages (website and app admin); shared petitions and campaigns are named.
- **"Top rated" courses** are sorted by their average rating, not the total of stars.
- The **Rescue Admin** role can now review groups (for volunteer groups).

**Education: classes, curriculum, one-to-one and moderation**
- **Live classroom:** learners **Raise hand**; the teacher sees who is in class now (raised hands first), can lower a hand, **mute** someone in the class chat, or **remove** them from that class (with a reason; they can't rejoin it or watch its broadcast, and are told). **Let back in** undoes it. External Zoom/Meet links can't be controlled from here.
- **Admin → Education → a course:** "Class monitoring" shows each class's attendance (joined, in class now, muted, removed) and its chat, with Hide / Show again.
- **Curriculum:** teachers group their course into **modules** with **lessons** (text, plus a video or other material) and put classes into modules. Learners tick lessons off; progress counts them.
- **At your own pace:** a course can be self-paced (lessons instead of dated classes). It needs at least one lesson to be sent for review, and is completed when every lesson is done.
- **Lesson videos:** teachers upload videos up to 500 MB (website or app); the server converts them, and only the teacher, enrolled learners (and their parents) and the Education team can play them. They are kept in `storage/private`, not in `public/`.
- **One-to-one:** a course can be "Students book times with you". The teacher sets weekly availability (Education → My teaching → Bookings); enrolled learners pick a free time in the next 4 weeks and ask; the teacher accepts (a private class only that learner sees) or declines; either can cancel.
- **Learning plans:** parents can let a child's teachers see the child's plan; adults get their own plan. Teachers see shared plans and, per student, attendance, work handed in and marked, average mark, lessons done and last class.
- **Consent:** parents see when they agreed to each course and to recordings, and can withdraw (takes the child off the course) or stop agreeing to recordings.
- **Time zones:** reminders and "class moved" notices give the time in each member's own zone (Settings → Preferences → Time zone; without one, the course's zone, saying so).
- **Add to calendar** on a class page and **Download my classes** on My learning (.ics files).
- Courses and teacher profiles can be **translated** like posts ("Translate" / "Show original").
- **Complaints:** **Report** on course pages and teacher profiles sends a complaint to the Education team (and Support). One open complaint per course or teacher per member.
- **Teacher profile changes:** when an approved teacher edits their public profile, it goes live but appears under Admin → Education → Teacher profile changes (website and app), showing before and after: **Looks fine** or **Put it back** (the teacher is told why). Both are in the audit log.
- **App admin:** course reviews can be hidden and restored, as on the website.

**Community, messages, privacy, Cavalry and notifications**
- **Replies to comments** on community posts (one level), on the website and in the app. The comment's author is told; anonymous repliers stay anonymous.
- **Search finds posts** (text only; never an anonymous post by its author's name). The website's **Chat rooms** page has search, category and room-type filters.
- **Messages:** **Archive**, **Mute** (no alerts, still unread), **Search** (names and message text) and **Delete conversation** (for you only; the other person keeps theirs). On the website, a new message pops up while the site is open, and the browser can show notifications (Settings → Notifications → On this browser).
- **Settings → Security:** recent sign-ins and failed attempts (device, partly hidden address) and **Sign out of all other devices**. Sign-ins now record the device and address; the Privacy page says so.
- **Settings → Privacy:** **Private profile** (only mutual followers see posts, lists and details; posts in rooms are unchanged) and **Who can message me** (everyone, people I follow, nobody new).
- **Report** a class chat message (goes to the Education team, who can hide it) or a group (goes to the Groups team). Admins without community post rights see only their own team's reports.
- **Rescue:** completed requests are shown apart from closed ones, with totals (all time and this month, volunteers who helped). **Near me** sorts requests by distance (the position isn't saved). A verified organisation's request has **Support this rescue** (once payments are on); the organisation sees the gifts per request.
- **Member profiles** show a verified first responder's or organisation's public details (training, experience, organisation, availability; never documents or private details).
- First responders can add a **proof of affiliation** to their application.
- **Elderly Care:** a place type, a Rescue request kind ("Older person in need") and a campaign category.
- **Emails** for comments and replies, confession activity, Rescue, free enrolment, class changes and cancellations, and announcements, each switchable under Settings → Notifications (comments and confessions are off by default; at most one email per conversation per hour). Announcements are emailed only to members who allow it, 50 at a time. Confession owners are told when people support their confession (never who); a free enrolment now confirms in-app and by email. The two new emails can be edited in Admin → Settings → Email templates.

### Release with the new Cavalry layout: Rescue and First Responders pages (not deployed yet)
Steps: in [Next deploy](#next-deploy).

What changes for the team (website and app):
- **Cavalry page order:** "In danger right now?", then two boxes opening **Rescue** and **First Responders**, then Help requests, Incident reports, Cavalry chat rooms, Verified organisations.
- **Rescue page** (`/cavalry/rescue`): live first, a row per category; boxes for homeless people, food distribution, animals, vulnerable families; help requests; requests in the member's country; volunteer opportunities; the member's activity; verified organisations; helping-safely rules.
- **Post a volunteer opportunity** has its own form ("How many volunteers?", at least 1). It's saved as a help request that asks for volunteers.
- **First Responders page** (`/cavalry/responders`): safety rules, then live by category; eight report types; incident reports; the member's activity; the public list of verified responders; who can do what.
- **12 new live categories** (4 Rescue, 8 First Responders) with their section's rules. Manage them in Admin → Live → Categories, but **don't rename them yet**: renaming changes the slug, and the Cavalry pages match boxes to categories by slug. The go-live picker groups categories by section.
- **New incident types:** Emergency rescue operation, Community safety, Public update (shown as "Emergency awareness"). "Crime" now reads "Street crime or gangs".
- **Verified responders are listed publicly:** display name, training, years, organisation, availability. Never their legal name, ID or skills notes.
- **"Available now":** a verified responder switches it on for 12 hours. Available responders are listed first.
- Live cards: a verified broadcaster's badge reads "Verified", so the name always shows.

### Release completing Education: reviews, assignments, the class page, progress (not deployed yet)
Steps: in [Next deploy](#next-deploy).
Handed-in files are stored encrypted in `storage/private/course-submission/` (in the daily backup). Never delete that folder, and never change `DOCUMENTS_SECRET`. The `classes_safety_notice` migration only rewrites the Classes category's notice if an admin hasn't already changed it.

What changes for the team:
- **Admin → Education → a course** now lists its reviews. The Education team can hide a review with a reason (the reviewer is told) and restore it later. A hidden review isn't shown or counted in the rating. A review edited after it was hidden is flagged for another look. Both actions are in the audit log.
- Teachers can set **assignments and quizzes**, mark recorded classes, add class recordings, see each course's performance and earnings, and list their qualifications and years of teaching. Nothing here needs the team's approval. Banned words are refused everywhere, as before.
- Each class now has a **class page** with a chat and questions. The teacher runs it (close the chat, hide messages). Learners can only write from 15 minutes before the class to 15 minutes after it, and a parent writes for a child.
- Members can **rate and review** a course once one of its classes has taken place.
- A broadcast a teacher links to a class becomes **unlisted**, so lessons no longer show in the public live list. If the teacher records it, students find the recording on the class page once it ends.
- **A class broadcast is only for the course's teacher and enrolled students.** Someone else who opens its link sees "This is a class" and a button to the course: no video, chat or recording. Its video address is signed and stops working after the lesson's time limit plus an hour, so a copied address can't be passed around.
- **A teacher's ordinary profile shows a Teacher section**, on the website and in the app: their headline, subjects, courses, students and rating, with a link to their teacher page (and, on their own profile, to their teaching). A teacher uses the site like any member; teaching is an add-on. The teaching page links to both "View my teacher page" and "View my profile".
- On a teacher's own class, the button says what it does: **Start class** (opens their broadcast controls), **Open studio** (while live) or **Open meeting**, not "Join class". Once the class's broadcast has ended there's nothing to start, so the button goes away; the recording is on the class page. In the app, a class's Start, Attendance and Class page sit side by side in one bar.
- **The Live page shows a row per category.** With "Everything" picked (the default), each category that has someone live gets its own row: its name, how many are live, its busiest broadcasts side by side and **See all**, which opens that category. A quiet category with one broadcast still shows when a busy one has dozens; before, the page listed only the 30 busiest overall. Broadcasts without a category come last, under "More live now". Picking a category still shows just that one, as before. Website and app.
- On the website's broadcast page, a teacher (or anyone broadcasting) can **share their screen**, a window or a tab, with the tab's sound. PDF or PowerPoint slides are presented this way from their own app. They can also **present slides** saved as images (PNG or JPG), which shows them with their camera in a corner, turned with the arrows or the arrow keys. Viewers see the switch without the broadcast stopping. Phones can't share a screen, so on a phone only the slides button shows.

Tested on 15 Dec with MediaMTX v1.22.1 locally (50 checks, all passing).

### Release with Groups and group chat (not deployed yet)
Steps: in [Next deploy](#next-deploy).

What changes for the team:
- New groups wait for approval in **Admin → Groups → Review** (the sidebar shows how many are waiting, and admins with **Manage groups** get a notification). Approve, with the category corrected if needed, or reject with a reason the creator reads. A live group can be taken down with a reason: nobody can open it, its chat becomes read-only, and its members are told. **Restore** brings it and its chat back. Every decision is in the audit log.
- **Admin → Groups → Categories** adds, edits, reorders and retires group categories. A category can only be deleted while no group uses it.
- Custom roles don't get **Manage groups** by themselves: tick it under People → Roles for any role that should review groups.
- A petition posted in a group is put to the members' vote. It only shows as "Supported by" the group once two thirds of the members vote to support it. Posting it also puts a message in the group's chat, from the member who posted it, with a card showing the vote.
- Members can start a mission in their group: a call for help with a start and end time, a place to meet and, optionally, how many responders it needs. Missions take no donations (the site refuses any payment to them). They go through the normal campaign review (Admin → Campaigns; the "waiting for review" notice names the group). When a mission is approved the first time, a message about it is posted in the group's chat, and it shows on the group's page.
- Group members, and any member with an approved Responder verification, can respond to a mission. Responses stop once the number it asked for is reached, and anyone can give their spot back before it ends. The organiser gets a notification for each response. Only the organiser, the group's members and the responders see who's coming. Removing a member from the group also removes their responses, unless they responded as a verified responder.
- A group's owner (or a moderator, for plain members) can remove a member. That also takes out every petition the member posted in the group, and they can't rejoin until let back in.
- Each approved group gets its own chat room (slug `group-<group slug>`) the first time a member opens the group. It doesn't appear in the chat room list; joining and leaving happen on the group.

### 7 Dec 2026: moved the live server from the September build to master `75c4135`
All one-off steps of the releases below were done on the live server that day, except MediaMTX steps 1 and 6 to 12 and the phone app build. The live database had been kept up to date with `prisma db push` and matched none of the migrations exactly, so instead of `db:baseline` the remaining difference (2 new tables, 4 new columns, 2 extended lists, nothing removed) was applied by hand and all three migrations were marked as applied with `prisma migrate resolve --applied`. From now on, `npm run db:migrate` only.

### Release with live streaming
1. `npm ci --include=dev` (adds the `hls.js` player).
2. `npm run db:migrate` (migration `20261206000000_live_reports`).
3. MediaMTX: [section 5](#5-live-streaming-mediamtx).
4. Translations: "Check the code", then "Update the list".
5. New phone app build so members can broadcast from the phone.

### Release with member emails, Saved places, safer RSVPs, Help page and data download
1. `npm run db:seed-member-emails` (create-only; existing templates aren't touched).
2. Admin → Email templates: read the three new ones.
3. Translations: "Check the code", then "Update the list".

### Release with the start-up checks and health check, 5 Dec 2026
1. Before restarting, check `.env` against [section 1](#1-the-live-server).
2. Install with `npm ci --include=dev` from now on.
3. Add the uptime monitor for `/api/public/health`.

### Release with commit `3c69ce6` (reports, My submissions, reminders, refunds), 5 Dec 2026
The first release using migrations. Stripe: make sure all 13 webhook events in [section 6](#6-settings-in-the-admin-panel) are ticked; this release relies on the refund and dispute ones.

### Release with profile backgrounds (app Menu and Appearance redesign), 10 Dec 2026
`npm run db:migrate` adds one nullable column, `users.profileBackground` (migration `20261210000000_profile_background`). Nothing else to do.

### Release with the audit bug fixes, 12 Dec 2026
`npm run db:migrate` applies three migrations:
- `20261212000000_admin_sessions_valid_from`: adds `admin_users.sessionsValidFrom`.
- `20261212000100_admin_log_actions`: adds new values to `admin_action_logs.action`.
- `20261212000200_self_deactivation`: adds `users.selfDeactivatedAt`.

All three are additive, so no existing data changes.

What changes for the team:
- **Moderators** can no longer save site, email, storage or cache settings, edit email templates, change a member's email or delete members. Give these jobs to an Admin or Owner.
- **Admin sessions** are signed out everywhere when that admin's password is reset or the account is deactivated.
- **Password resets while email is off:**
  - "Forgot password" now tells members it's unavailable and to contact support.
  - An Admin or Owner can use "Send password reset" on the member's page to get a one-time link valid for 10 minutes. Check who you're talking to before handing it over.
- **Self-deactivated accounts:** a member who deactivated their own account switches it back on by signing in. Accounts an admin deactivated still need an admin.

### Release with role-based admin access, 13 Dec 2026
`npm run db:migrate` applies `20261213000000_admin_roles`. It:
- adds two tables, `admin_team_roles` and `admin_role_assignments`;
- creates the ten built-in roles;
- gives every existing **Admin** the *General Admin* role and every **Moderator** the *General Moderator* role, so they keep what they could do;
- adds four values to `admin_action_logs.action`;
- lets audit entries outlive the admin who made them (`admin_action_logs.adminId` becomes nullable, `ON DELETE SET NULL`).

Nothing is deleted. Run it with `npm run db:migrate`, never `prisma db push`.

What changes for the team:
- **Owners are now called Super Admins.** Only they can manage the team, the roles and the audit log (System → Audit log).
- **Everyone else gets what their roles allow.** A Super Admin can give one admin several roles, edit any role's permissions under People → Roles, or create new roles. Changes apply on the admin's next click; nobody has to sign in again.
- **Moderators lose read-only access** to the site settings pages and the email log. Admins with the General Admin role keep it.
- **Only Super Admins see the team list.** Others can still change their own name and email.
- **Deleting an admin keeps their audit entries.** They show as "Deleted admin".
- Some roles are for modules that aren't built yet. Until those modules ship, Confession Moderator, Rescue Admin, First Responders Admin and Education Admin can only view members. Customer Support Admin can view and manage members.

After the deploy, sign in as a Super Admin and open People → Roles. Check that each existing admin has the role you expect.

### Release with verification (responders, teachers, rescue organisations), 13 Dec 2026
Before restarting:
1. Add `DOCUMENTS_SECRET` to `.env`: 32 or more random characters (`openssl rand -hex 32`). Keep a copy with the other secrets. It encrypts members' ID papers and certificates; losing or changing it makes them unreadable.
2. Make sure the folder for the documents can be created: by default `storage/private` inside the app folder, owned by the user the app runs as. Add it to the backup script next to the database dump (the files are encrypted, so the backup is safe to keep off the server).

Then `npm run db:migrate` applies `20261214000000_verification`: three new tables and new values in three lists. Nothing existing changes.

What changes for the team:
- New **Verifications** page (sidebar and app admin home). First Responders Admins see responder applications, Education Admins teacher applications, Rescue Admins organisation applications; Super Admins see all three.
- Opening an applicant's document is recorded in the audit log.
- Members find it under **Settings → Verification**. Nothing on the site depends on being verified yet; the Rescue, First Responders and Education modules will.

### Release with the Confession Wall, 13 Dec 2026
Nothing to add to `.env`. `npm run db:migrate` applies `20261215000000_confession_wall`:
- new columns on `users`, `confessions` and `confession_comments`;
- a new table `confession_reports`;
- new values in four lists;
- the eight launch categories, only if the wall has none.
Existing confession rows keep their status. Any that are `PENDING` from the old wall show up in the new queue.

What changes for the team:
- The **Confession Wall** is back for members: `/confessions` on the website, Menu → Confessions in the app.
- Confessions go up at once. Any with a banned word wait for a moderator. To hold every confession instead, switch on **Admin → Confessions → "Hold every new confession for review"**.
- Confession Moderators (and Super Admins) get **Admin → Confessions**: the queue, the wall's own reports, categories and that setting.
- A moderator can find out who wrote an anonymous post only after it has been reported, by giving a reason. Every lookup is in the audit log and on the confession's page.
- Robert's open questions 2.1 to 2.4 were answered with our suggestions (see [docs/features/confessions.md](docs/features/confessions.md)). Change them there if he decides otherwise.

### Release with Cavalry part 1 (Rescue and First Responders live), 13 Dec 2026
Nothing to add to `.env`. `npm run db:migrate` applies `20261216000000_cavalry_live`:
- four new columns on `live_categories`;
- the **Rescue** and **First Responders** live categories. If a category with slug `rescue` or `first-responders` already exists, it is given the new rules instead of being duplicated.

Every existing live category stays open to anyone, with no section.

What changes for the team:
- New **Cavalry** page for members: `/cavalry` on the website, Menu → Cavalry in the app. It shows the local emergency number first.
- On **Admin → Live → Categories** each category now has:
  - a Cavalry section;
  - "Who can go live";
  - a safety notice;
  - "Donations only to verified responders and organisations".
- First Responders is for verified first responders only. Rescue is open to everyone. In both, donations go only to verified responders and organisations.
- **Cavalry chat rooms** now let verified first responders and rescue organisations in straight away, and turn everyone else away with a pointer to verification. Requests that were already waiting can still be approved.
- Have someone check the emergency numbers in `src/lib/emergency-numbers.ts` for each country we launch in.
- Robert's questions 3.1, 3.2, 3.3 and 3.5 were answered with our suggestions. 3.7 (alerts to nearby responders) is left open. See [docs/features/cavalry.md](docs/features/cavalry.md).

### Release with Cavalry part 2 (help requests and incident reports), 13 Dec 2026
Nothing to add to `.env`. `npm run db:migrate` applies `20261217000000_cavalry_requests`: four new tables (`aid_requests`, `aid_volunteers`, `aid_updates`, `aid_reports`) and new values in three lists. Nothing existing changes.

What changes for the team:
- Members can post **Rescue help requests** and **First Responders incident reports** from the Cavalry page. Any member can offer to help on a Rescue request; only verified first responders can respond to an incident (question 3.6, our suggestion).
- **Admin → Cavalry**: Rescue Admins see Rescue requests, First Responders Admins see incidents, Super Admins see both. The queue holds posts with a banned word and lists reported ones; admins can approve, take down (with a reason), restore, and mark posts resolved or closed. The dashboard shows what is waiting.
- Incidents always show the local emergency number. Locations are rounded to about 1 km and photos need the poster's consent tick.

### Release with Education part 1 (courses and teachers), 13 Dec 2026
Nothing to add to `.env`. `npm run db:migrate` applies `20261218000000_education_courses`:
- five new tables: course categories, teacher profiles, courses, class sessions, enrolments;
- new values in three lists;
- the ten launch subjects, only if there are none.

What changes for the team:
- New **Education** section for members: `/education` on the website, Menu → Education in the app.
  - Verified teachers can write courses with classes and send them for review.
  - Members can browse, enrol and see their classes in My learning.
- **Admin → Education** (Education Admins and Super Admins): the course review queue. Every new course waits here until it is published or sent back with a note, and published courses can be taken down. Also the subject categories.
- Courses for teenagers and children need a teacher who is verified to work with children. Nobody can enrol in a children's course until parent accounts arrive (part 2).
- Robert's questions 5.1, 5.2, 5.8, 5.10 and 5.11 were answered with our suggestions (see [docs/features/education.md](docs/features/education.md)).

### Release with Education part 2 (parents and children), 13 Dec 2026
Nothing to add to `.env`. `npm run db:migrate` applies `20261219000000_education_families`. It adds a table for children's profiles and three new columns on course enrolments. Existing enrolments become the member's own.

What changes for the team:
- Parents can add their children (first name and birth year only) under **Education → Family**. They can enrol them in teens', children's and all-ages courses, ticking a consent box.
- Teachers see the child's first name, age and parent, and can only message the parent.
- Accounts stay 18+. Letting 16- and 17-year-olds have their own accounts would be a change to the terms, for Robert and his lawyer (questions 5.3 and 5.4).

### Release with Education part 3 (paid courses and donations to teachers), 13 Dec 2026
Nothing to add to `.env`. `npm run db:migrate` applies `20261220000000_education_payments`:
- a price and a donations switch on courses;
- a purpose (donation or course fee), the course and the learner on donations;
- the paying fee on enrolments.

Every existing course is free and every existing donation stays a donation.

What changes for the team:
- Teachers can price a course. Members buy places **on the website** (Stripe Checkout), and the place is confirmed as soon as Stripe confirms the payment. The app shows the price and opens the website.
- Students can donate to a course's teacher, unless the teacher switched that off.
- Course fees credit the teacher like donations: same hold, same payout fee, same payouts. **The platform's cut is the existing payout fee** in Admin → Payments (question 1.1).
- Refunds are the Finance Admin's call (question 1.5), from Admin → Donations. Refunding a course fee removes the student's place.
- Nothing works until payments are switched on with Stripe keys in Admin → Payments. **Do one test purchase in Stripe test mode first.**

### Release with Education part 4 (joining classes), 13 Dec 2026
Nothing to add to `.env`. `npm run db:migrate` applies `20261221000000_education_classroom`:
- a broadcast link and a meeting link on classes;
- an attendance table;
- a new "who can go live" value;
- the **Classes** live category, for verified teachers only.

What changes for the team:
- Teachers add a meeting link (https) or one of their broadcasts to each class. Enrolled students get a "Join class" button from 15 minutes before the class, and attendance is recorded.
- **The two-way classroom (LiveKit) is still pending.** It needs its own server; see question 5.5. When it is set up, it replaces the meeting link inside the same button.

### Release with support tickets, complaints, disputes and appeals, 13 Dec 2026
Nothing to add to `.env`. `npm run db:migrate` applies `20261222000000_support_tickets`: two new tables and new values in three lists.

What changes for the team:
- Members open support requests from **Help & support**: get help, make a complaint, raise a payment problem, or appeal a decision taken on their content or account.
- **Admin → Support**: the Customer Support Admin role (`support.manage`) answers, adds staff notes, assigns requests and sets priorities.
  - Finance Admins also see payment disputes.
  - Members see replies as "*first name* from World We Care".
- Appeals only name real decisions. The decision itself is reversed on its own admin page.

### Release with notification settings, announcements and class reminders, 13 Dec 2026
Nothing to add to `.env`. `npm run db:migrate` applies `20261223000000_notifications`. It adds:
- members' notification settings;
- class reminder times;
- the announcements table;
- new values in three lists;
- the new **Send announcements** permission (`members.announce`) for the General Admin role.

What changes for the team:
- Members choose which groups of notifications reach them by push and by email under **Settings → Notifications**. The in-app list keeps everything, and crisis alerts can't be muted.
- **Admin → Announcements** sends a message to everyone, or to teachers, responders, organisations, parents or students. It is logged.
- Class reminders go out the day before and an hour before, in the same background loop as event reminders. No cron job is needed.

### Release with finance reports, 13 Dec 2026
No migration and nothing to add to `.env`.

What changes for the team:
- **Admin → Finance reports** (Finance Admins) shows money in by cause, refunds, payouts, the platform's payout fees and donations to World We Care, for any date range and grouped by day, week or month.
- It has CSV downloads of donations and payouts for the accountant. The payout file shows the method type only, never account details.

### Release with suspensions and the audit log for more admins, 13 Dec 2026
Nothing to add to `.env`. `npm run db:migrate` applies `20261224000000_suspensions_audit`:
- two columns on `users`;
- two new audit actions;
- the new **See the audit log** permission (`system.audit`) for the General Admin role.

What changes for the team:
- On a member's page, **Suspend** signs them out and blocks sign-in for 1 to 365 days, with a reason. It lifts by itself, and their posts stay up. **Ban** is still the permanent option.
- **Admin → Audit log** is now open to anyone with "See the audit log", not only Super Admins. It can be filtered by member and searched.

### Release with learning material for courses (not deployed yet)
Steps: in [Next deploy](#next-deploy).
Files are stored encrypted in `storage/private/course-material/` (in the daily backup). Never delete that folder, and never change `DOCUMENTS_SECRET`.

What changes for the team:
- Teachers can add files (PDF, photos, Word, PowerPoint, Excel, up to 20 MB) and links to a course or a class. Enrolled students and parents see them on the course and in My learning.
- **Admin → Education → a course** lists its material. The Education team can open any file, and can remove material with a reason; the teacher is told.

### Release with content warnings and the age limit (not deployed yet)
Steps: in [Next deploy](#next-deploy).

What changes for the team:
- Authors can tick "Content warning" on posts, broadcasts and help requests. Members see sensitive media blurred behind "tap to view" unless they change **Settings → Sensitive content**. Signed-out visitors don't see sensitive media at all, because members are 18 or over.
- Moderators can add a warning (it's then locked, and the author is told) or remove one: Community Moderators on posts, Live Streaming Moderators on broadcasts, the Rescue and First Responders admins on help requests.
- **Admin → Live → Categories** has "New broadcasts start with a content warning".

### Release with the unusual-activity monitor (not deployed yet)
Steps: in [Next deploy](#next-deploy).
The check runs inside the app every hour; no cron job.

What changes for the team:
- **Admin → Unusual activity** (anyone with Manage members) lists members with many reports or blocks, brand-new accounts messaging lots of strangers, repeated banned words, refunds or disputes, or a payout soon after joining.
- Mark a flag reviewed once you've looked. It reopens if things get worse. Nothing is done to members automatically.

### Deployed to the live server, 13 Dec 2026
Every release from 10 Dec up to suspensions and the audit log went live together as master `e01e6e9`. Learning material, content warnings and the activity monitor came after it and are in the next deploy. See [section 0](#0-where-things-stand).

### Release with "Inspired" and "Inspirers" (not deployed yet)
The client renamed **Followers** to **Inspired** and **Following** (the people you follow) to **Inspirers**, on the website and in the app. Steps: in [Next deploy](#next-deploy).

The Follow button now reads **Get inspired**, and **Inspired** once tapped. "Follows you" is now "Inspired by you", "Who to follow" is "Who might inspire you", and the notification reads "{name} is now inspired by you" (older notifications keep their old text). Following Video topics and following a help request are unchanged, because they aren't people.

### Older one-off scripts
Each changes nothing unless given `--apply`.
- If a database still has `fanbase` tables, run `prisma/rename-fanbase-to-library.sql` before `npm run db:migrate`.
- `npm run reports:check`, then `npm run reports:fix` if it finds anything. Run after `npm run db:migrate`.
- `npm run heroes:check`, then `npm run heroes:fix` if it finds anything.
