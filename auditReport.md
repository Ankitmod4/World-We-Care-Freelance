# WorldWeCare: Phase 1 Audit of the Existing Platform

**Date:** 12 December 2026
**Scope:** Phase 1 of `Worldwecare New Requirement.pdf`, covering sections 1.1 to 1.6, plus the parts of sections 2, 3, 5, 7, 8 and 9 that the existing code already touches.
**Method:** a code audit of the backend and API, the website, the admin panel and the mobile app, with every claim checked against the source. Paths are relative to `worldwecare.com/`, except those that start with `Mobile/`.

**Status key:** **WORKING** means built and usable. **PARTIAL** means some of it exists. **MISSING** means not built. **BROKEN** means built but not working correctly.

---

## Summary

1. **The core platform is solid.** These all work on the API, website, admin and mobile app:
   - registration and login
   - profiles and settings
   - the community feed
   - chat rooms
   - private messages
   - blocking and reporting
   - the support map
   - live streaming with recordings
   - donations and withdrawals
   - account deletion and data export
2. **The Cavalry section was never built.** "Cavalry" exists only as a type of private chat room that needs admin approval to join. There is no Cavalry page, no verification, and no connection to live streaming. Robert's concern is correct.
3. **The Confession Wall was removed.** The database tables are still there, but the website pages, API and admin screens are empty folders, and the mobile app never had it. It has to be rebuilt. The Gratitude wall is a near-complete template for it.
4. **Live streaming works but cannot yet limit who broadcasts in a category.** Rescue and First Responders can be added as live categories, but the "verified responders only" rule needs new code. Streaming is one-to-many only; a classroom with two-way video and screen sharing needs a new component, such as LiveKit.
5. **Payments support donations and withdrawals, not course sales.** Teacher donations and teacher withdrawals can reuse what exists. Paid courses with automatic enrolment, per-teacher commission and partial refunds are new work.
6. **Admin roles are too coarse, and there are serious security holes.** There are only three roles (Owner, Admin, Moderator), and a Moderator can do almost everything, including actions that allow taking over a member's account. These must be fixed before any new admin roles are added.
7. **Nothing exists yet for Education, First Responders, rescue requests, volunteer sign-up, verification documents or support tickets.**

---

## 1.1 User Management

| Requirement | Status | Notes |
|---|---|---|
| Registration & login | **WORKING** | All platforms. Rate-limited; banned and deactivated accounts get clear messages (`src/app/api/user/auth/*`, `Mobile/src/app/(auth)/`). |
| Profiles & account settings | **WORKING** | All platforms. Includes appearance and profile backgrounds. |
| Privacy & account management | **PARTIAL** | Has anonymous-by-default, blocking, deactivate, delete and data export. Missing: private profile, "who can message me", follower visibility. Members cannot reactivate their own account. |
| Notification preferences | **PARTIAL** | Mobile has one push on/off switch per device and a digest. No per-type preferences on any platform; nothing on the website. |
| User activity | **PARTIAL** | Sign-in, sign-up and password events are recorded but visible only to admins. Members cannot see their own activity or sessions. |

**Blocker:** email is switched off (on standby), so **forgot-password and email change cannot complete**. A member who forgets their password is locked out (`src/lib/email.ts:55`, `src/lib/account.ts:35`).

## 1.2 Community Rooms & Anonymous Posting

| Requirement | Status | Notes |
|---|---|---|
| Community rooms & discussion | **WORKING** | 4 tiers (Public, Support, Crisis, Cavalry), with join approval, slow mode, rules, pins, replies, reactions, room moderators and live updates. All platforms. |
| Anonymous posting & privacy | **PARTIAL** | Feed posts and comments hide the author correctly. **Chat messages do not** (see the security section). Blocking can be used to unmask anonymous authors. |
| Comments, replies, interactions | **PARTIAL** | Feed has 6 reactions, saves, comments, and edit/delete. **Feed comments have no replies** (flat). Chat and Gratitude have replies. |
| Category management & search filters | **PARTIAL** | Room categories have admin management. **Feed posts have no categories**, are not in site search, and can only be filtered by country. |
| Reporting & moderation | **WORKING** | One admin queue for posts, comments and chat messages, on website admin and mobile admin. |
| Auto-moderation | **PARTIAL** | Banned words are masked with `***` when shown, but nothing is blocked or held for review. There is no auto-hide after repeated reports. |

## 1.3 Private Messaging

| Requirement | Status | Notes |
|---|---|---|
| One-to-one messaging | **WORKING** | Requests inbox, read receipts, typing indicator, images, delete own message. All platforms. |
| Message notifications | **WORKING** | Push only, by design. No in-app entry or email. |
| Conversation management | **PARTIAL** | No archive, **no mute** (the database column exists but is unused), no delete-conversation, no search. |
| Blocking & reporting | **WORKING** | All platforms; reports include earlier messages as context. |

## 1.4 Community Support Map

| Requirement | Status | Notes |
|---|---|---|
| Location-based listings | **WORKING** | Places with address, map pin, hours, contacts, needs and photos; members submit and admins approve. |
| Nearby food banks, shelters, organisations | **WORKING** | "Near me" search with radius on web and mobile. |
| Location & category filters | **WORKING** | Type, country, region, text, donor-only, saved filter sets. |
| Organisation information quality | **PARTIAL** | Members can report wrong or closed listings. Missing: "last verified" date, organisations claiming their own listing, verified-organisation badge. Seed data is sample data (27 places). |
| Public access | **PARTIAL** | **Signed-out visitors cannot see the map**, even though it is meant to help people in need find support. |
| Android map | **PARTIAL** | Needs a Google Maps key; until it is set, the app shows an "Open in Maps" button instead of the map. iOS works. |

## 1.5 Existing Community Categories

The seven categories are spread over different sections and are not one shared list. Place types are fixed in the database, so adding one needs a database migration.

| Category | Where it exists today |
|---|---|
| Animal Rescue | Covered by the Animal Shelter place type; chat category; Town Hero category |
| Animal Shelters | Place type; chat room |
| Food Banks | Place type; chat room; campaign and petition category; Town Hero category |
| Volunteering | Event category; chat room; streak type |
| Elderly Care | **Chat room only** |
| Education | Chat room only, plus "Children & schools" categories |
| Fundraising | Event category; chat room; campaigns with donations (no fundraising goal) |

| Requirement | Status | Notes |
|---|---|---|
| Category management | **PARTIAL** | Each section has its own category list; there is no shared one. |
| Activity updates | **PARTIAL** | Only through each place's chat room; there is no updates feed. |
| Volunteer participation | **MISSING** | No volunteer sign-up, shifts or hours. The nearest thing is event RSVP. |
| Reporting | **WORKING** | For stale listings. |

## 1.6 Live Streaming & Cavalry

### What Cavalry is today

Cavalry is **one of four chat-room tiers** and nothing more. A Cavalry room is a chat room where joining sends a request that a room moderator or admin approves by hand. "Verified" only means someone clicked Approve; the only automatic check is a verified email. There is no Cavalry page, no member profile, no verification, no activities and no connection to live streaming. The database comment calls it "verified members, real-world action (Wave 3)", and that Wave 3 was never built. No Cavalry room exists unless an admin created one by hand.

| Cavalry question | Status |
|---|---|
| Who can join | **PARTIAL**: anyone can request; approval is manual with no criteria |
| How members are verified | **MISSING** |
| What members can do | Ordinary chat only |
| Connection to live streaming | **MISSING** |

### Live streaming

| Requirement | Status | Notes |
|---|---|---|
| Going live | **WORKING** | From browser and phone (WebRTC/WHIP to MediaMTX); viewers watch low-latency HLS. Phone broadcasting needs a development or preview build, not Expo Go. |
| Who may go live | **WORKING** | Every member with a verified email, unless an admin turns streaming off for them. |
| Viewer comments | **WORKING** | Rate-limited. Broadcasters cannot mute or ban a commenter. |
| Ending streams, time limit, stale clean-up | **WORKING** | |
| Recordings / replays | **WORKING** | Signed links; retention enforced. |
| Reporting a stream; admin end and ban | **WORKING** | Acting on a report ends the stream. |
| Donations to a live stream | **WORKING** | |
| Visibility | **PARTIAL** | Public or unlisted only; no members-only option. |
| Separate categories | **WORKING** | Admins manage live categories. |
| Restricting a category to verified broadcasters | **MISSING** | Needs a broadcast rule on the category, a verified-role source, and a check when a stream is created. Small to medium change. |
| Two-way video / screen share (classroom) | **MISSING** | One-to-many only. A classroom needs an SFU (recommended: LiveKit, self-hosted). |
| RTMP / OBS streaming | Not available | Switched off in MediaMTX; can be enabled if wanted. |

---

## Sections 2 and 3: What Exists for the New Modules

### 2. Confession Wall

All user and admin features are **MISSING**: anonymous or public posting, edit and delete, categories, likes, comments, reports, search, and moderation. Only the database tables remain (`Confession`, `ConfessionCategory`, `ConfessionSupport`, `ConfessionComment`). The route folders under `src/app/confessions` and `src/app/api/*/confessions` are empty and not tracked in git.

**Fastest path:** copy the **Gratitude wall**. It already has approval, correct anonymous redaction, categories, threaded comments and reactions. Then add edit, search, reports, a moderation history, and logging when admins reveal an anonymous author.

### 3.1 Rescue

| Item | Status | What exists |
|---|---|---|
| Rescue live category | **PARTIAL** | Admins can create it, but cannot restrict it |
| Rescue / assistance requests | **MISSING** | |
| Volunteer opportunities | **PARTIAL** | Events with RSVP |
| Activity updates | **MISSING** | |
| Location-based information | **PARTIAL** | Places have map pins and "near me"; events do not |
| Volunteer tracking | **PARTIAL** | RSVP only; no attendance or hours |
| Donations to verified activities | **PARTIAL** | Donations work but recipients are not verified; places and organisations cannot receive donations |
| Admin: verify organisations, approve groups, track completion | **MISSING** | |

### 3.2 First Responders

| Item | Status |
|---|---|
| Responder registration, profile, ID and qualification checks, organisation, skills, availability | **MISSING** |
| Limiting actions to verified responders | **MISSING** |
| Incident reporting by ordinary members | **MISSING** (closest: the chat panic button) |
| Directing people to emergency services | **PARTIAL**: the panic button shows US 988 details only |
| Emergency stream removal | **WORKING** |

---

## Money (Sections 5, Reuse for Education and Rescue)

| Item | Status | Notes |
|---|---|---|
| Payment gateway | **WORKING** | Stripe Checkout and webhooks (signature-checked, 13 events, idempotent). No PayPal. |
| Donations to members, events, live streams, campaigns | **WORKING** | |
| Receipts | **PARTIAL** | Email receipt only, and email is switched off |
| Member balances, hold period, withdrawals, payout methods | **WORKING** | Admin sends the money by hand; no Stripe Connect; no KYC or tax forms |
| Platform commission | **PARTIAL** | One global rate (default 1%) taken at withdrawal; no per-course or per-teacher commission |
| Refunds | **PARTIAL** | Admin-only, full remaining amount only |
| Currency | **PARTIAL** | USD only |
| Paid course purchase with automatic enrolment | **MISSING** | No product, order or enrolment models |
| Financial reports | **PARTIAL** | Totals and lists only; no date ranges, CSV export or commission report |

**Important for paid courses in the phone app:** Apple and Google normally require their own in-app purchase system for digital content (such as courses) bought inside the app, and they take 15–30%. Donations are treated differently. This needs a decision before building paid courses (added to `questionsForRobert.md`).

---

## Admin Panel and Roles (Section 7)

- **Admin accounts are separate from member accounts: WORKING.** They use a separate table, cookie and secret.
- **Roles: PARTIAL.**
  - There are three roles: Owner, Admin and Moderator. Each admin has exactly one role.
  - Owner can do everything.
  - Admin can do everything except manage admins, Stripe credentials and a few owner settings.
  - **Moderator is blocked only from money, stream settings and a few deletions, and can do everything else.**
- **The website admin sidebar is not filtered by role.** The mobile admin already is.
- **None of the 9 required roles exist.** Super Admin is roughly Owner, and Finance Admin is roughly Admin. Rescue, First Responders, Education and Support have nothing to administer yet.
- **Platform statistics dashboard: WORKING.**
- **Audit log: PARTIAL.**
  - Users, admins, posts, comments, reports, payouts and refunds are logged.
  - Live-stream actions, settings changes, email templates, chat moderation, events, places, campaigns and Stripe credential changes are **not logged**.
  - Admins revealing anonymous authors is **not logged**.
  - There is **no audit-log viewer**.
- **Escalations: MISSING.** Report queues have no assignee, priority or escalation.
- **Customer support tickets, complaints and disputes: MISSING.** The contact page is an email link only.

**Moving to role-based access (RBAC):**
- What exists today: 125 admin route files, 194 `requireAdmin` calls, 5 owner checks, 7 money checks and about 13 inline role checks. Each needs a permission key.
- What's needed:
  1. Permission keys and a role table, so one admin can hold several roles.
  2. A `requirePermission()` helper.
  3. Sidebar filtering.
  4. A role editor.
  5. Updating the mobile admin's permission map.
- Estimate: **3–5 developer days**, plus the role-editor screen.

---

## Notifications (Section 8)

Every in-app notification is also sent as a push. Email is used only for events and payouts, and only once email is switched on.

| Required notification | Status |
|---|---|
| New comments and replies | **WORKING** (in-app and push; no email) |
| Donation confirmations | **WORKING** |
| Payout updates | **WORKING** |
| Emergency reports | **PARTIAL**: chat panic button only |
| Payment confirmations | **PARTIAL**: donor receipt email only |
| Confession activity, rescue updates, teacher verification, enrolment, class reminders, schedule changes | **MISSING**. Event reminders and event-change notices can be copied for classes. |
| Admin announcements to all members | **MISSING** |
| Per-type preferences (in-app / push / email) | **MISSING** |

---

## Security, Privacy and Moderation (Section 9)

| Requirement | Status | Notes |
|---|---|---|
| Secure authentication | **PARTIAL** | bcrypt passwords; signed httpOnly cookies; members can sign out everywhere. **No 2FA. Admin sessions cannot be revoked.** Rate limits are in memory and reset on restart. |
| Role-based access | **PARTIAL** | See section 7 |
| Privacy controls | **PARTIAL** | See 1.1 |
| Child safety & parental consent | **MISSING** | |
| Secure document storage | **MISSING** | Every upload is public under `public/uploads/`. **ID and certificate documents for teachers and responders cannot be stored safely yet.** This needs private storage plus an access-checked download. |
| Content reporting & moderation | **WORKING** | |
| Live-stream monitoring & removal | **PARTIAL** | Admins can end streams and ban streamers; no live monitoring view |
| Admin activity logs | **PARTIAL** | See section 7 |
| Backup & recovery | **PARTIAL** | Daily database backup kept 7 days, but on the same server; the script is not in the repo |
| Suspension | **PARTIAL** | Deactivate and permanent ban only; no time-limited suspension |
| Appeals | **MISSING** | |
| Data retention & deletion | **PARTIAL** | Account deletion and export work; no retention policy for logs, reports and notifications |

---

## Bugs Found

> **Status, 12 December 2026: all 18 bugs below are fixed.** The fixes were tested against a local server: 42 checks passed. Two things were tested only by reading the code:
> - Bug 6 (IP headers), because there is no nginx locally.
> - The new logs for ending a live stream and Stripe settings changes.
>
> Two leftovers from bug 18 are kept on purpose:
> - `CONFESSION_PENDING` is needed by the Confession Wall rebuild.
> - `mutedAt` is needed by conversation mute.

### Critical: fix before any new work

1. **A Moderator can take over any member's account.**
   - Who can do it: any Moderator, through three unguarded admin routes.
   - The routes:
     - Edit email templates (`src/app/api/admin/email-templates/[id]/route.ts:41`).
     - Change the email-sending settings and key (`src/app/api/admin/settings/email/route.ts:49`).
     - Change a member's email address (`src/app/api/admin/users/[id]/route.ts:30`).
   - How the takeover works: by changing the reset template, the sending account or the member's email, a moderator can capture password-reset links.
   - Two more routes need the same fix:
     - A moderator can also **permanently delete members** (`users/[id]/route.ts:54`).
     - A moderator can **repoint all upload URLs** to another server (`settings/storage/route.ts:34`).
   - Fix: limit all of these to Owner (or Admin).
2. **Anonymous chat messages expose the real author.** The server sends the real name, photo and user id of anonymous chat posters to every reader; the apps only hide it on screen (`src/lib/chat-user.ts:139-141`). This affects every room with anonymous posting.

### High

3. **Blocking can unmask anonymous authors.** Blocking someone hides their anonymous posts too, which reveals who wrote them (`src/lib/posts-feed.ts:289`, `src/lib/chat-user.ts:481`, `src/lib/comments.ts:184`).
4. **The panic button can be abused.** Any member can send unlimited "URGENT: crisis alert" notifications to every admin, for any room, including rooms they are not in (`src/app/api/user/chatrooms/[slug]/panic/route.ts:15`). There is no membership check and no rate limit.
5. **Admin sessions cannot be revoked.** A stolen admin cookie stays valid for up to 30 days, even after a password reset.
6. **The login rate limit can be bypassed** by faking the `X-Forwarded-For` header (`src/lib/rate-limit.ts:88`). The MediaMTX IP allowlist has the same problem (`src/app/api/mediamtx/auth/route.ts:73`).
7. **Forgot-password is unusable while email is off.** See 1.1.

### Medium

8. **Moderation actions not logged:**
   - live-stream end and streaming ban
   - direct chat moderation
   - Gratitude approve/reject
   - Stripe credential changes
9. **Messages unread badge can get stuck.** If you block someone who sent you an unread message, the badge stays at 1 forever (`src/lib/dm.ts:470`).
10. **Messages to banned or deactivated members are still accepted** in an existing conversation (`src/lib/dm.ts:228`).
11. **"Closest first" on the map can be wrong after page 1**, because paging happens before sorting by distance (`src/lib/places.ts:222`).
12. **Donations are still accepted for events that have ended.** The end date is checked only in the interface (`src/lib/donations.ts:180`).
13. **Admin payout totals mix test and live money** (`src/lib/payouts.ts:580`).
14. **Editing a place removes its donor badge** and sends it back for review, which takes it off the map (`src/lib/places-admin.ts:368`).

### Low

15. **Mobile category links fail.** `/places?category=food-banks` and similar links open with no filter (`Mobile/src/app/(app)/places/index.tsx:51`).
16. **All map pins on the phone are the same colour**, even though the code says they are coloured by type (`Mobile/src/features/places/components/PlacesMap.tsx:111`).
17. **Members cannot reactivate an account they deactivated themselves**, although the code describes deactivation as reversible.
18. **Dead code and stale docs:**
    - empty confession folders
    - the unused `CONFESSION_PENDING` value
    - the unused `mutedAt` column
    - `docs/FEATURES.md` item #44 describes a bug that has since been fixed

---

## Reusable Building Blocks

| New need | Reuse |
|---|---|
| Confession Wall | Gratitude wall (approval, anonymous redaction, categories, threaded comments, reactions); existing Confession tables; shared category manager; report queue |
| Verification (teachers, responders, organisations) | The submit → pending → approve/reject pattern from events, places and petitions; admin notifications; audit log. Needs new private document storage. |
| Rescue / First Responders streaming | MediaMTX pipeline, publish grants, recordings, admin end and ban, live categories |
| Rescue requests, volunteers, location | Place geocoding and "near me"; event RSVP; per-place chat rooms |
| Teacher donations and earnings | Donation ledger, balances, hold period, withdrawals, payout methods, refunds and disputes |
| Paid courses | Stripe Checkout and webhook pipeline (new order and enrolment branch needed) |
| Class reminders and schedule changes | Event reminder scheduler and event-change notices |
| Notifications | `createUserNotification` (in-app and push); `emailNotice` once email is on |
| Reports for new content | Report queue: add a new kind for confessions, rescue posts, teachers |
| Admin role checks | Mobile admin already filters by permission (`Mobile/src/features/admin/utils/roles.ts`) |
| Mobile UI | Design system in `Mobile/src/ui/` (cards, gradient buttons, list rows, form sections, step indicator, segmented control, state views, skeletons) and the admin form helpers |
| Web UI | `components/ui/`, `components/admin/`, report modal, confirm dialog, threaded comments, entry card |

---

## Recommended Next Steps

1. **Fix the critical and high security bugs (1–7) first.** They are small, contained changes, and the new modules (children, ID documents, payments) make them more dangerous.
2. **Build role-based admin access.** Every new module needs its own admin role.
3. **Add private document storage and one shared verification flow**, used by teachers, responders and organisations.
4. Then follow the agreed phases: Confession Wall, Rescue and First Responders, then Education.
5. Get Robert's answers from `questionsForRobert.md`. The payment questions and the app-store question decide how paid courses are built.
