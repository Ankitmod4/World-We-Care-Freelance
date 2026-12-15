# Live server access (World We Care)

This explains how a new computer connects to the live server over SSH, how to deploy, and how the server is set up.

**No secrets are in this file, because this repository is public.** The private SSH key, the passwords and the `.env` values stay on the server and on the owner's computer. Each new computer gets access by sending its own *public* key (step 2 below).

Checked against the server on 16 Dec 2026.

---

## 1. The server

| What | Value |
|---|---|
| Provider | Hostinger VPS `srv1929956` |
| IP address | `2.25.118.85` |
| OS | Ubuntu 24.04 LTS |
| SSH user | `root` |
| SSH port | `22` |
| Login | SSH key (one key per computer) |
| Website | https://worldwecare.com (DNS on Cloudflare) |
| Live streaming | https://stream.2-25-118-85.sslip.io (MediaMTX) |

---

## 2. Give a new computer access

### 2.1 On the new computer: make a key

Windows (Git Bash), macOS or Linux:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/wwc_live -C "your-name-or-computer"
cat ~/.ssh/wwc_live.pub
```

- `~/.ssh/wwc_live` is the **private** key. Never share it, paste it in a chat or commit it.
- `~/.ssh/wwc_live.pub` is the **public** key: one line starting with `ssh-ed25519`. This is the one to send.

### 2.2 Someone who already has access: add the public key

Send the `.pub` line to someone who can already log in. They run this on their own computer (change the key line):

```bash
ssh -i ~/.ssh/hostinger_vps root@2.25.118.85 \
  'echo "ssh-ed25519 AAAA...the-new-key... your-name-or-computer" >> /root/.ssh/authorized_keys'
```

To remove a computer later, delete its line from `/root/.ssh/authorized_keys` on the server.

### 2.3 On the new computer: connect

```bash
ssh -i ~/.ssh/wwc_live root@2.25.118.85
```

The first time, answer `yes` to the fingerprint question.

### 2.4 Optional shortcut

Add this to `~/.ssh/config` on the new computer:

```
Host wwc-live
    HostName 2.25.118.85
    User root
    Port 22
    IdentityFile ~/.ssh/wwc_live
    IdentitiesOnly yes
```

After that, `ssh wwc-live` is enough. For scripts and Claude sessions, add `-o BatchMode=yes` so a failed login stops instead of waiting for a password.

---

## 3. Where things are on the server

| What | Where |
|---|---|
| Git clone of this repo | `/var/www/worldwecare.com` (remote `origin` = `https://github.com/Ankitmod4/World-We-Care-Freelance.git`, branch `master`) |
| The running app (Next.js) | `/var/www/worldwecare.com/worldwecare.com` |
| App settings (secrets) | `/var/www/worldwecare.com/worldwecare.com/.env` |
| Uploaded images and videos | `/var/www/worldwecare.com/worldwecare.com/public/uploads/` |
| Encrypted private files | `/var/www/worldwecare.com/worldwecare.com/storage/private/` |
| Backups | `/root/backups/` |
| Backup script | `/root/wwc-backup.sh` |
| Database login for backups | `/root/.wwc-db.cnf` |
| Last build log | `/root/wwc-build.log` |
| Cron logs | `/var/log/worldwecare-digest.log`, `/var/log/worldwecare-sweep.log`, `/var/log/worldwecare-backup.log` |

**Never build or run npm in the repo root** (`/var/www/worldwecare.com`). It still holds old untracked files from 7 Dec. Always `cd` into the `worldwecare.com/` subfolder first.

---

## 4. How the server is set up

### Software

| Software | Version |
|---|---|
| Node.js | 24.20.0 |
| npm | 11.19.0 |
| pm2 | 7.0.4 |
| nginx | 1.24.0 |
| MySQL | 8.0 |
| MediaMTX | runs as the `mediamtx` system service |

### pm2 (keeps the app running)

- One app, named `world`, working folder `/var/www/worldwecare.com/worldwecare.com`, listening on `127.0.0.1:3000`.
- Useful commands: `pm2 list`, `pm2 logs world --lines 100`, `pm2 restart world --update-env && pm2 save`.

### nginx (the web server in front)

- Sites in `/etc/nginx/sites-enabled/`: `worldwecare.com` and `stream.2-25-118-85.sslip.io`.
- `worldwecare.com` and `www.worldwecare.com` on ports 80 and 443 forward to `http://127.0.0.1:3000`.
- `/uploads/` is served straight from disk: `alias /var/www/worldwecare.com/worldwecare.com/public/uploads/;`. Both trailing slashes matter.
- `stream.2-25-118-85.sslip.io` forwards to MediaMTX on `127.0.0.1:8888` (HLS), `127.0.0.1:8889` (WebRTC) and `127.0.0.1:9996` (playback).
- After editing: `nginx -t && systemctl reload nginx`.

### HTTPS certificates

- Let's Encrypt, in `/etc/letsencrypt/live/` for `worldwecare.com` and `stream.2-25-118-85.sslip.io`. They renew automatically (certbot).

### Firewall (ufw)

Open ports: `22/tcp` (SSH), `80/tcp` (HTTP), `443/tcp` (HTTPS), `8189/udp` and `8189/tcp` (MediaMTX video). Everything else is closed.

### Database

- MySQL 8 on the same server; the database is named `worldwecare`.
- The app's login to it is `DATABASE_URL` in the `.env`; the backup's login is `/root/.wwc-db.cnf`.
- Change the database only with migrations: `npm run db:migrate`. **Never run `prisma db push` on the live database.**

### `.env` (names only; the values stay on the server)

| Name | What it is |
|---|---|
| `DATABASE_URL` | MySQL connection string |
| `ADMIN_SESSION_SECRET` | signs admin logins |
| `USER_SESSION_SECRET` | signs member logins |
| `PAYMENTS_SECRET` | encrypts payment settings saved in the admin panel |
| `DOCUMENTS_SECRET` | encrypts verification documents and course files. **Never change it**: files already saved could no longer be opened. |
| `APP_URL` | `https://worldwecare.com` |
| `GEOCODER_CONTACT` | contact sent to the map-lookup service |
| `NODE_ENV` | `production` |

Stripe and PayPal keys are not in the `.env`. They are entered in the admin panel and are not set yet.

### Scheduled jobs (root crontab, `crontab -l`)

| When | What |
|---|---|
| Every hour | Email digests: `npx tsx prisma/send-digests.ts` |
| 03:30 every day | Clean up unused media: `npm run -s media:sweep:apply` |
| 02:00 every day | Backup: `/root/wwc-backup.sh` |

The unusual-activity scan and the event reminders run inside the app itself, not from cron.

### Backups

`/root/wwc-backup.sh` saves into `/root/backups/`:
- a gzipped MySQL dump, `db-worldwecare-<date>.sql.gz`;
- a tar of `public/uploads` and `storage/private`, `uploads-<date>.tar.gz`. Upload backups older than 7 days are deleted.

---

## 5. Deploy a new version

First commit and push to `master` on GitHub. Then, on the server:

```bash
/root/wwc-backup.sh
cd /var/www/worldwecare.com && git fetch -q origin && git merge --ff-only -q origin/master
cd /var/www/worldwecare.com/worldwecare.com
npm ci --include=dev            # only if package-lock.json changed
npm run db:migrate
npm run db:seed-group-categories   # once, with the Groups release (safe to repeat); see "Next deploy" in deployment.md for any other one-off step
npm run build > /root/wwc-build.log 2>&1; echo "build exit $?"
pm2 restart world --update-env && pm2 save
curl -s https://worldwecare.com/api/public/health   # should print {"ok":true}
timeout 300 npm run -s i18n:extract -- --apply     # loads new text into the translation table
```

- If the build fails, the old version keeps running. Read `/root/wwc-build.log`, fix the code, push, and run the steps again.
- During the restart, curl can time out for a few seconds. Don't run these steps under `set -e`.
- The server pulls from the public GitHub repo, so it needs no GitHub login.

---

## 6. Commit and push code from a new computer

```bash
git clone https://github.com/Ankitmod4/World-We-Care-Freelance.git
cd World-We-Care-Freelance
git config user.name "Your Name"
git config user.email "you@example.com"
```

- Pushing needs write access to the GitHub repo: the owner adds you as a collaborator. Sign in with `gh auth login` or a GitHub personal access token. Never put the token in a file in the repo.
- Commit straight to `master`; don't create branches.
- Never commit `.env` or `.env.local`.

### Local setup (website and API)

```bash
cd worldwecare.com
npm install
# create .env.local with your own local MySQL DATABASE_URL and test secrets (never the live values)
npm run db:migrate
npm run dev -- -H 0.0.0.0 -p 3000
```

The mobile app is in `Mobile/` (Expo): `npm install`, then `npx expo start`.

---

## 7. Rules

- One SSH key per computer. Never share or commit a private key.
- Never run `prisma db push` on the live database. Use `npm run db:migrate`.
- Never change `DOCUMENTS_SECRET`. Don't change payment settings or enter real payment keys without the owner.
- Run `/root/wwc-backup.sh` before every deploy.
- More detail: `worldwecare.com/deployment.md`.

## 8. Security to-do

The server still allows **password login for root over SSH** (`PasswordAuthentication yes`). Once every computer that needs access has its own key, turn it off: set `PasswordAuthentication no` in `/etc/ssh/sshd_config`, then run `systemctl reload ssh`. Before closing your current session, check from a second terminal that key login still works.
