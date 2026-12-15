# Cavalry: Rescue and First Responders

Requirement module 3 (Worldwecare New Requirement.pdf): the Live Streaming **Rescue** category, the **First Responders** category, and the review of the **Cavalry** section.

It ships in two parts:

| Part | What | Status |
|---|---|---|
| 1 | Cavalry live categories (who may broadcast, safety notices, verified-only donations), the Cavalry hub, Cavalry chat rooms for verified members, emergency numbers | **Done** |
| 2 | Help requests and incident reports (Rescue requests, First Responders incidents, volunteers, updates, reports, admin queues) | **Done** |
| 3 | The hub split into a **Rescue** page and a **First Responders** page (PDF §3.1 and §3.2), three more incident types, the public list of verified responders and their "Available now" switch | **Done** |

## What we found when we reviewed Cavalry

Before this module, "Cavalry" was only a chat-room tier (`ChatTier.CAVALRY`, "verified members"). There was no verification system, so a Cavalry room was really a room where any member could ask to join and a moderator approved them by hand. Cavalry had no connection with live streaming, no page of its own, and the Rescue and First Responders categories did not exist.

## Decisions taken without Robert's answer

Robert has not answered questions 3.1 to 3.7 in `questionsForRobert.md`. We used our suggestions. Change them here, in the admin panel, or in the code shown, if he decides otherwise.

| Question | What we built | Where to change it |
|---|---|---|
| 3.1 What Cavalry is | **Option A.** Cavalry is the name of the whole section, holding Rescue and First Responders. Cavalry chat rooms are its community rooms. | `src/lib/cavalry.ts` |
| 3.2 Who can go live in Rescue | **Any member** who can already go live. | Admin → Live → Categories → Rescue → "Who can go live" |
| 3.3 Who can go live in First Responders | **Verified first responders only.** Other members can watch, comment and (in part 2) report an incident. | Same, on First Responders |
| 3.4 Responder verification | Done in module 2: ID plus a qualification, 18 or over. See [verification.md](verification.md). | `src/lib/verification-kinds.ts` |
| 3.5 Rescue donations | **Yes, but only to verified** first responders and rescue organisations, in both categories. Donating to anyone else's stream in these categories is refused. | Admin → Live → Categories → "Donations only to verified…" |
| 3.6 Volunteers | **Any member** can offer to help on a Rescue request that asks for volunteers. Only **verified first responders** can respond to a First Responders incident. The person who posted accepts or declines each offer. | `volunteerBlock()` in `src/lib/aid-requests.ts` |
| 3.7 Emergency alerts | **Only the emergency number is shown.** No alerts to nearby responders: that needs push notifications, location consent and a legal review. Left as an open question. | n/a |

Also decided:
- **Cavalry chat rooms** admit verified first responders and rescue organisations **straight away**, because their verification is already the approval. Anyone else is told to apply under Settings → Verification instead of waiting in a queue. Join requests already pending from before this release can still be approved by a room moderator.
- **Teachers** (also a verification kind) don't count for Cavalry.

## Live categories

`LiveCategory` has four new columns. Admins set them on **Admin → Live → Categories**.

| Field | Values | Effect |
|---|---|---|
| `section` | `RESCUE`, `FIRST_RESPONDERS`, or empty | Puts the category in that Cavalry section of the hub. Empty means an ordinary category. |
| `broadcastRule` | `ANYONE`, `VERIFIED`, `VERIFIED_RESPONDER`, `VERIFIED_RESPONDER_OR_ORGANIZATION`, `VERIFIED_ORGANIZATION`, `VERIFIED_TEACHER` (the Classes category, [education.md](education.md)) | Who may go live. Checked when the stream is created **and** every time it goes live again, so a verification suspended in between stops the broadcast. |
| `safetyNotice` | Text, up to 1000 characters | Shown to the broadcaster before going live and to viewers above the player. |
| `donationsVerifiedOnly` | true / false | Donations on a stream in this category are refused unless its owner is a verified first responder or rescue organisation. Team broadcasts (no owner) are allowed. |

The migration seeds two categories:
- **Rescue** (`rescue`): anyone, verified-only donations, with a notice about consent and privacy.
- **First Responders** (`first-responders`): verified responders, verified-only donations, with a notice about calling the emergency services and staying safe.

If a category with either slug already exists, it is given the section and rules instead of being duplicated.

The rule code is in `src/lib/broadcast-rules.ts`.

Where the rules are enforced:
- `createStream` and `whyNotAllowedToResume` in `src/lib/live-streams.ts`;
- `createCheckout` in `src/lib/donations.ts`;
- `joinRoom` and `getRoomForUser` in `src/lib/chat-user.ts`.

Each refusal message ends with "Apply under Settings → Verification." so the member knows what to do.

## Verified badges

Every stream card (`LiveStreamCard.ownerVerified`, also in the admin stream list) lists the owner's approved verifications. The apps show "Verified first responder" or "Verified organisation" next to the name. They are looked up in one query per list.

## The Cavalry hub

`/cavalry` on the website, Menu → Cavalry in the app. Signed-out visitors can read it, like `/live`.

From top to bottom:
1. **The emergency number** for the viewer's country, before anything else, with a line saying World We Care is not an emergency service.
2. **Two boxes**, one opening the **Rescue** page and one the **First Responders** page. Each shows how many are live, the open requests or incidents, and (First Responders) how many verified responders there are.
3. **Help requests** (Rescue) and **Incident reports** (First Responders): the open count, the most urgent posts, "See all", and "Ask for help" / "Report an incident".
4. **Cavalry chat rooms**.
5. **Verified rescue organisations**: name, type, country, website (http/https only), and the number of verified first responders. Legal names, registration numbers and contact roles are never shown.
6. A **Get verified** card for members who aren't (a sign-in card when signed out).

### The Rescue page (§3.1)

`/cavalry/rescue`, and Cavalry → Rescue in the app. From top to bottom: the emergency number; Ask for help, Post a volunteer opportunity, and Go live when allowed; **live broadcasts from rescues** (placed high on purpose: live comes first); **What Rescue is for**: tiles for homeless people (shelter), food distribution, animals and vulnerable people and families, each with its open count, a link to its list and an "Ask for help" button that opens the form on that kind, plus the other kinds as chips; help requests; requests in the viewer's country; **volunteer opportunities** (open requests that still need volunteers: `volunteersNeeded > volunteerCount`); the member's own activity (posted, helping, helped, updates written); a note that donations go only to verified people and organisations, then the verified organisations; the rules for helping safely.

"Post a volunteer opportunity" opens the request form with `?volunteers=1`. It is the same `AidRequest` underneath, but the form is worded for someone organising help rather than needing it (its own heading, intro, placeholders and button, back link to Rescue), and "How many volunteers?" moves up under the description, starting at 3 and never below 1. Editing it later uses the ordinary form.

### The First Responders page (§3.2)

`/cavalry/responders`, and Cavalry → First Responders in the app. From top to bottom: **Safety first** rules (call the emergency number first, never confront criminals, film only from a safe place, no victims' or children's faces or addresses, restricted activity only for verified responders); Report an incident, Go live when allowed, Become a verified responder; **live broadcasts from responders**; **What you can report**: tiles for natural disasters, accidents, emergency rescue operations, animal emergencies, community safety, street crime or gangs, corruption and emergency awareness (`PUBLIC_UPDATE`), plus the other kinds as chips; the member's responder profile with the **Available now** switch, or the four steps to become one; incident reports; reports in the viewer's country; the member's activity; **verified first responders**; who can do what.

### Live by category

The PDF's categories are live categories too (migration `20261231000001_cavalry_live_types`): four in Rescue and eight in First Responders, each with its section's rules copied from the main Rescue or First Responders category. `CAVALRY_LIVE_KINDS` in `src/lib/cavalry.ts` matches each one, by slug, to the request kind whose tile it belongs to (`animal-rescue` → `ANIMAL`, `natural-disasters` → `NATURAL_DISASTER`, and so on).

On each page, the live block shows a row per category with someone on air, busiest first, using the Live page's own rows ("See all" opens the category on `/live`). Each tile shows "N live" (to `/live?category=`) and "Go live" (to `/live/new?category=`) when the member may broadcast there. The section's main category still takes broadcasts and gets its own row; a category an admin adds to a section gets a row but no tile. The go-live picker groups categories under Everyday, Rescue and First Responders, puts the section the link came from first, and shows a section the member can't use as one "verified only" line.

### Verified first responders and "Available now"

The list comes from approved `RESPONDER` verification applications (newest per member), available ones first. Each shows the display name and avatar, the training, years of experience, organisation, usual availability (on call, weekends, occasionally) and a link to the profile. The legal name, ID documents and the free-text skills are **never** shown to others; the responder sees their own skills on their profile card.

`users.responderAvailableUntil`: a verified responder switches "Available now" on for **12 hours** (`RESPONDER_AVAILABLE_HOURS` in `src/lib/cavalry.ts`). Empty or past means off. Nobody is alerted: it only puts them first in the list with a green badge (question 3.7 is still open).

### Emergency numbers

`src/lib/emergency-numbers.ts` holds the numbers for about 60 countries, including the whole EU (112). The viewer's country comes from their profile. Signed-out visitors' country comes from `?country=XX`, which the app fills from the device region.

For a country not in the table we show 112 and 911, which most mobile networks route to the local service. The table is in code on purpose: a wrong number typed into an admin form is worse than a missing one. **Have someone local check the numbers before launch in each new market.**

## API

| Method | Path | Who | What |
|---|---|---|---|
| GET | `/api/user/cavalry[?country=XX]` | Anyone | The hub: `sections` (categories with `canBroadcast`, live streams), `emergency`, `organizations`, `responderCount`, `rooms`, `me` |
| GET | `/api/user/live/categories` | Anyone | Now includes `section`, `broadcastRule`, `safetyNotice`, `donationsVerifiedOnly`, and `canBroadcast` (null when signed out) |
| GET | `/api/user/live` | Anyone | Categories as above; stream cards include `ownerVerified` and the category's `section`, `safetyNotice`, `donationsVerifiedOnly` |
| POST | `/api/user/live` | Member | Refused with a verification message when the category's rule isn't met |
| GET | `/api/user/chatrooms/[slug]` | Member | New `joinNeedsVerification`. `joinNeedsApproval` is now false for Cavalry rooms |
| POST | `/api/user/chatrooms/[slug]/join` | Member | Cavalry rooms: joins verified members at once, refuses others |
| POST | `/api/user/donations/checkout` | Member | Refused for a `donationsVerifiedOnly` stream whose owner isn't verified |
| GET/POST | `/api/admin/live-categories` | `live.moderate` | New fields in and out; bad values give 400 |
| PATCH | `/api/admin/live-categories/[id]` | `live.moderate` | Same; `null` clears `section` and `safetyNotice` |
| GET | `/api/user/cavalry/requests` | Anyone | Requests by `section`, `status` (active/done/all), `kind`, `countryId`, `urgency`, `q`, `sort` (new/urgent), `mine=1`, `volunteering=1`, `needsVolunteers=1` (still short of volunteers); `cursor` paging. Hub sections also carry `requests: {open, recent}` |
| GET | `/api/user/cavalry/section/rescue` or `/responders` `[?country=XX]` | Anyone | One section's page (`SectionPageResponse`): `view` (categories, live, requests), `liveRows` (a row per live category with someone on air: `category`, `kind`, `total`, up to 10 `streams`), `liveByKind` (tile kind → live category slug and count), `emergency`, `openByKind`, `local`, `volunteering` and `organizations` (Rescue), `responders` (First Responders), `responderCount`, `availableNow`, `me` (activity, own responder profile). Any other name gives 404 |
| POST | `/api/user/cavalry/availability` | Verified first responder | `{available: boolean}`; returns `{availableUntil, hours}`. 403 for anyone else |
| POST | `/api/user/cavalry/requests` | Member | Post a help request or incident (`AidRequestInput`). `PENDING` when held |
| GET / PATCH | `/api/user/cavalry/requests/[id]` | Anyone / author | Detail with emergency number, updates, volunteers and `me` (what the viewer may do) / edit |
| POST | `/api/user/cavalry/requests/[id]/status` | Author | Open, in progress, resolved, closed; optional note |
| POST / DELETE | `/api/user/cavalry/requests/[id]/volunteer` | Member | Offer to help or respond / withdraw |
| POST | `/api/user/cavalry/requests/[id]/volunteers/[volunteerId]` | Author | Accept or decline an offer |
| POST | `/api/user/cavalry/requests/[id]/updates` | Author, accepted volunteers, verified responders and organisations | Add an update |
| DELETE | `/api/user/cavalry/requests/[id]/updates/[updateId]` | Its writer | Delete your update |
| POST | `/api/user/cavalry/requests/[id]/report` | Member | Report (misleading, unsafe, privacy, spam, other) |
| GET | `/api/admin/cavalry/requests` | `rescue.manage` / `responders.manage` | The queue for the admin's sections, with counts per filter |
| GET | `/api/admin/cavalry/requests/[id]` | Same | Everything, including removed updates, reports and history; `actions` allowed |
| POST | `/api/admin/cavalry/requests/[id]/decision` | Same | approve, remove (reason), restore, resolve, close, reopen |
| POST | `/api/admin/cavalry/updates/[updateId]` | Same | Remove or restore an update |
| GET | `/api/admin/cavalry/reports` | Same | The report queue by status |
| POST | `/api/admin/cavalry/reports/[id]` | Same | Resolve, dismiss, or take down (reason) |

Types are in `docs/api-types.ts`:
- namespace `Cavalry`;
- additions to `MessagingLive`, `AdminContent.AdminLiveCategory` / `AdminLiveCategoryInput`, and `AdminCore.AdminStream`.

## Screens

| Where | Website | App |
|---|---|---|
| Hub | `/cavalry` | Menu → Cavalry (`(app)/cavalry`) |
| Rescue | `/cavalry/rescue` | `(app)/cavalry/rescue` |
| First Responders | `/cavalry/responders` | `(app)/cavalry/responders` |
| Going live | `/live/new`: categories the member can't use are greyed out with the reason; the safety notice is shown before "Go live" | `(app)/live/new`, the same |
| Watching | `/live/[slug]`: safety notice, verified badge, donate hidden when the owner can't receive | `(app)/live/[slug]`, the same |
| Cavalry room | "Get verified" instead of "Join" for members who aren't | The same |
| Admin | Admin → Live → Categories: section, who can go live, safety notice, verified-only donations. Admin → Live: verified and section badges | Admin → Categories → Live; Admin → Live |
| Help requests and incidents | `/cavalry/requests` (Rescue, First Responders, Mine, Volunteering), `/cavalry/requests/new?section=`, `/cavalry/requests/[id]`, `/cavalry/requests/[id]/edit`; the hub shows each section's open count and most urgent posts | `(app)/cavalry/requests`, `…/new` (also edits with `?id=`), `…/[id]`; the same on the hub |
| Cavalry moderation | `/admin/cavalry`, `/admin/cavalry/[id]`, `/admin/cavalry/reports`; sidebar → Cavalry; dashboard attention items | Admin → Cavalry requests, its detail and reports; queue cards on the admin home |

## Help requests and incident reports (part 2)

One table, `AidRequest`, with a `section`:
- **Rescue help request:** "this family needs food", "an injured dog on my street". Kinds: food, shelter, clothing, medical, animal, transport, supplies, community, other.
- **First Responders incident report:** "flooding on the high street", "a crash on the A64". Kinds: natural disaster, accident, fire, medical emergency, animal emergency, missing person, emergency rescue operation, community safety, street crime or gangs, corruption, public update (emergency awareness), other. **Any member can report an incident**; only verified first responders can respond (Q3.3).

Every request has a title (5–160), a description (20–5000), an urgency (low, medium, high, critical), a country (defaults to the member's), an optional city, and an optional approximate location.

**Privacy and safety:**
- The location is **rounded to two decimals (about 1 km)** before it is saved, so it never points at a doorstep. The forms tell members not to give an exact address.
- A photo must be one of our own uploads and needs a **consent tick** ("everyone recognisable agreed"). Without the tick it is refused. When the author deletes their account the photos go too.
- Every incident shows the **emergency number for its country** first, with "World We Care is not an emergency service".
- A banned word in the title, text or city **holds** the post (`PENDING`) for the section's admins; editing it out puts it back up.

**Statuses:** `PENDING` (held) → `OPEN` → `IN_PROGRESS` → `RESOLVED` or `CLOSED`, and `REMOVED` by a moderator. The author moves it along and can reopen; each change is added to the timeline with an optional note.

**Volunteers:** an offer (with an optional message only the author sees) is `OFFERED` until the author accepts or declines it. The volunteer is told either way; an accepted volunteer is told to message the author to arrange details (through the normal direct messages, so nobody's phone number or address is published). Anyone can withdraw their offer. `volunteerCount` counts accepted offers.

**Updates:** a timeline under the request. Who can post one:
- the author;
- accepted volunteers;
- verified first responders;
- verified rescue organisations.

Each update shows why its writer could post it (role badge). The author and accepted volunteers are notified of new updates (`AID_UPDATE`).

**Reports:** misleading (fake or misleading request), unsafe (puts someone in danger), privacy (shows someone without consent), spam, other. One open report per member per request. Reports go to the section's admins.

**Link to live:** the author can link one of their own broadcasts, shown on the request.

### Moderation

`/admin/cavalry` on the website, Admin → Cavalry in the app. Admins see the sections their roles cover:

| Section | Permission | Role |
|---|---|---|
| Rescue | `rescue.manage` | Rescue Admin |
| First Responders | `responders.manage` | First Responders Admin |

Super Admins see both.

**Queue filters:**
- held;
- reported;
- active;
- done;
- removed;
- all.

**Admin actions on a request:**
- approve a held post;
- take it down (needs a reason; closes its open reports);
- restore;
- mark it resolved, closed or reopened (posted as a "World We Care team" update);
- remove or restore single updates;
- resolve, dismiss or take down from a report.

The author is notified of each decision. Every action is in the audit log and on the request's page. The dashboard shows held and reported Cavalry posts for the admin's sections.

### Account deletion and data export

When a member deletes their account:
- their offers go;
- the requests they had been accepted on are recounted;
- their open requests are closed;
- their name on requests and updates becomes "Deleted member";
- their photos are removed;
- reports they filed lose the link to them.

The data export has a `cavalry` section with:
- the member's requests;
- offers;
- updates;
- reports filed.

## Tests

These checks were run against the local server (`scratchpad/m4/cav_tests.py`, 38 checks, all passing):
- the seeded categories and their rules;
- `canBroadcast` when signed out, for an unverified member and for a verified responder;
- going live in First Responders refused for an unverified member;
- the admin create/edit/clear round trip;
- bad rule, bad section and an over-long notice refused;
- the hub's sections;
- the emergency number from a hint, from the profile country, and the 112/911 fallback;
- a junk country hint ignored;
- a Cavalry room refusing an unverified member and admitting a verified one at once;
- the organisation directory using the organisation's name, dropping an unsafe website and not exposing private fields.

The rule matrix (`ruleAllows` for every rule × verification combination) and the emergency table were checked with a separate script.

Part 2: `scratchpad/m4/aid_tests.py`, 70 checks, all passing. They cover:
- **Validation:** bad section, wrong kind for the section, short title or text, remote photo, photo without consent, half a location, someone else's broadcast.
- **Posting:** location rounding, the default country and its emergency number, a banned word holding an incident (hidden from others and from the list).
- **Lists:** search, and the urgent sort.
- **Volunteers:**
  - any member offering on Rescue;
  - only the author accepting;
  - the public seeing only accepted volunteers, without their messages;
  - an unverified member refused on an incident while a verified responder can respond and withdraw.
- **Updates:** who may post (author, accepted volunteer and verified responder allowed; an outsider refused), notifications, deleting your own.
- **Status:** status changes are author-only.
- **Reports:** reporting and de-duplication.
- **Admin access:** section-scoped admin access (a Rescue Admin can't see incidents; a Finance Admin gets 403), notifications to the right admins.
- **Admin actions:** approve with history; take down through a report; restore; removing an update; resolving as the team; dashboard counts.
- **Hub summary.**
- **Data export.**
- **Account deletion:** a deleted volunteer is recounted, and a deleted author's open incident is closed and their photo dropped.

Not tested end to end locally, because streaming and donations are switched off on the development machine:
- going live with an allowed rule;
- the donation refusal.

The code paths are small and covered by the rule checks.

## Not done yet

- Members can't pick the location on a map yet; they can give a city or use "my approximate location".
- No automatic hold when a request gets many reports; moderators act on the report queue.
- Alerts to nearby responders (question 3.7).
- A way to report misleading fundraising on a stream specifically. Members can report a stream through the general report flow, and help requests have their own "misleading" report reason.
- The legal content policy and safety guidelines wording is for Robert's lawyer. The two seeded safety notices are a starting point and can be edited in the admin panel.
