# Cavalry: Rescue and First Responders

Requirement module 3 (Worldwecare New Requirement.pdf): the Live Streaming **Rescue** category, the **First Responders** category, and the review of the **Cavalry** section.

It ships in two parts:

| Part | What | Status |
|---|---|---|
| 1 | Cavalry live categories (who may broadcast, safety notices, verified-only donations), the Cavalry hub, Cavalry chat rooms for verified members, emergency numbers | **Done** (this document) |
| 2 | Help requests and incident reports (Rescue requests, First Responders incidents, volunteers, updates, reports, admin queues) | Next commit |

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
| 3.6 Volunteers | Part 2. Default: any member can volunteer for a Rescue request. Only verified responders can respond to First Responders incidents. | Part 2 |
| 3.7 Emergency alerts | **Only the emergency number is shown.** No alerts to nearby responders: that needs push notifications, location consent and a legal review. Left as an open question. | n/a |

Also decided:
- **Cavalry chat rooms** admit verified first responders and rescue organisations **straight away**, because their verification is already the approval. Anyone else is told to apply under Settings → Verification instead of waiting in a queue. Join requests already pending from before this release can still be approved by a room moderator.
- **Teachers** (also a verification kind) don't count for Cavalry.

## Live categories

`LiveCategory` has four new columns. Admins set them on **Admin → Live → Categories**.

| Field | Values | Effect |
|---|---|---|
| `section` | `RESCUE`, `FIRST_RESPONDERS`, or empty | Puts the category in that Cavalry section of the hub. Empty means an ordinary category. |
| `broadcastRule` | `ANYONE`, `VERIFIED`, `VERIFIED_RESPONDER`, `VERIFIED_RESPONDER_OR_ORGANIZATION`, `VERIFIED_ORGANIZATION` | Who may go live. Checked when the stream is created **and** every time it goes live again, so a verification suspended in between stops the broadcast. |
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
2. **Rescue** and **First Responders**: each section's categories, what is live now (up to 12, busiest first), and "Go live" only where the member is allowed to.
3. **Cavalry chat rooms**.
4. **Verified rescue organisations**: name, type, country, website (http/https only), and the number of verified first responders. Legal names, registration numbers and contact roles are never shown.
5. A **Get verified** card for members who aren't.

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

Types are in `docs/api-types.ts`:
- namespace `Cavalry`;
- additions to `MessagingLive`, `AdminContent.AdminLiveCategory` / `AdminLiveCategoryInput`, and `AdminCore.AdminStream`.

## Screens

| Where | Website | App |
|---|---|---|
| Hub | `/cavalry` | Menu → Cavalry (`(app)/cavalry`) |
| Going live | `/live/new`: categories the member can't use are greyed out with the reason; the safety notice is shown before "Go live" | `(app)/live/new`, the same |
| Watching | `/live/[slug]`: safety notice, verified badge, donate hidden when the owner can't receive | `(app)/live/[slug]`, the same |
| Cavalry room | "Get verified" instead of "Join" for members who aren't | The same |
| Admin | Admin → Live → Categories: section, who can go live, safety notice, verified-only donations. Admin → Live: verified and section badges | Admin → Categories → Live; Admin → Live |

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

Not tested end to end locally, because streaming and donations are switched off on the development machine:
- going live with an allowed rule;
- the donation refusal.

The code paths are small and covered by the rule checks.

## Not done yet

- Part 2: help requests, incident reports, volunteers (next commit).
- Alerts to nearby responders (question 3.7).
- A way to report misleading fundraising on a stream specifically. Members can report a stream today through the general report flow, and part 2 adds reports on requests.
- The legal content policy and safety guidelines wording is for Robert's lawyer. The two seeded safety notices are a starting point and can be edited in the admin panel.
