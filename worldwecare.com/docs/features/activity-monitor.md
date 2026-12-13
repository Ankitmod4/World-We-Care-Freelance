# Unusual activity (monitoring suspicious activity)

Requirement "Community Growth and Platform Management": the admin system should help the team "monitor suspicious activities". This page lists members whose recent activity looks unusual so the team can take a look. **Nothing happens to a member automatically.** The team acts from the member's page, by warning, suspending ([security.md](security.md)) or banning them.

## What gets flagged

The site checks every hour. An admin can also press **Check now**.

| Signal | What it means | Weight |
|---|---|---|
| Reported | Their posts, comments, confessions, chat messages or help requests were reported by **3 or more different members** in the last 7 days | 3, plus 1 for every 3 more reporters |
| Blocked | **3 or more members** blocked them in the last 7 days | 2 |
| Messaging strangers | They started **10 or more new conversations** in 24 hours | 2 |
| New and very busy | The account is **under 3 days old** and has **20 or more** posts and comments | 1 |
| Banned words | **3 or more** of their confessions or help requests were held for banned words in 7 days | 2 |
| Refunds and disputes | **2 or more** of their own donations were refunded or disputed in 30 days | 2 |
| Quick payout | They asked for a payout **within 14 days of joining** (last 30 days) | 3 |

The weights add up to a **score**, and the list is sorted by it. Banned members aren't listed. The thresholds are in `ACTIVITY_RULES` in `src/lib/activity-monitor.ts`.

**We don't record IP addresses or devices**, so "many accounts from one place" can't be spotted. Adding that would need a privacy-policy change.

## Reviewing

- **Open** flags are new or got worse. When new ones appear, admins with **Manage members** get a notification.
- **Mark reviewed**, with an optional note, closes a flag and records it in the audit log (`ACTIVITY_REVIEWED`). It **reopens by itself if the score goes higher**, and the team is told again.
- A flag disappears when its signals go quiet, unless it was reviewed, in which case the note is kept.
- A member's admin page shows their current flag, if any.

**Who can see it:** admins with **Manage members** (`members.manage`), meaning Super Admins, General Admins, Community Moderators and Customer Support Admins.

## API

Types are in `docs/api-types.ts` under `ActivityMonitor`.

| Method | Path | What |
|---|---|---|
| GET | `/api/admin/activity?status=OPEN\|REVIEWED\|ALL&page=&userId=` | The list (or one member's flag) |
| POST | `/api/admin/activity/scan` | Check now |
| POST | `/api/admin/activity/[id]` | `{action: "review" \| "reopen", note?}` |

## Screens

- Website: **Admin → Unusual activity** (`/admin/activity`), and a box on the member's admin page.
- App: **Admin → Unusual activity**.

## Tests

`scratchpad/m7/act_tests.py` runs against the local server:
- access: Manage members only;
- a quiet member isn't flagged;
- after three members report a post and three block its author, the author is flagged with REPORTED 3 and BLOCKED 3, score 5, and admins are told;
- marking it reviewed is logged; it stays reviewed while nothing changes, and reopens when three more reports push the score to 6;
- deleting the account removes the flag.

## Not done

- IP or device signals (see above).
- Automatic action, such as suspending, on a high score. This is left to people on purpose.
