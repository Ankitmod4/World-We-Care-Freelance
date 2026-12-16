# Notifications: preferences, announcements and class reminders

Requirement module 6 (Worldwecare New Requirement.pdf, "Notifications"). The audit's notification table listed three gaps:
- per-type preferences;
- admin announcements to all members;
- class reminders and schedule changes.

The module notifications (confessions, rescue updates, verification, enrolment, course changes) were added with their modules. This part adds the three missing pieces.

## Preferences

**Settings → Notifications** (website `/settings/notifications`, app Settings → Notifications).

Notifications are grouped. For each group, a member can switch **push** off, and for groups that send email, **email** off.

| Group | Types | Email? (default) |
|---|---|---|
| Social | likes, comments, replies, follows | comments on your posts and replies to your comments (off) |
| Messages | chat replies, mentions, reactions, direct messages | no |
| Events | approved, rejected, cancelled, changed, reminders | yes (on) |
| Submissions | places, petitions, campaigns, town heroes, groups | no |
| Confessions | reactions, comments and decisions on your confessions | yes (off) |
| Money | donations received, payouts | yes (on) |
| Cavalry | help request and incident updates, urgent requests in your country | yes (on) |
| Education | enrolment, classes moved or cancelled, course changes, class reminders | yes (on) |
| Account | verification and support replies | yes (on) |
| Announcements | messages from the team | yes (on) |

**Chatty emails** (comments, replies, confession activity, help-request updates and offers) go out at most once an hour per member per conversation. The claim is one conditional UPDATE on the member's `notificationPrefs` (`emailSent`: hashed thread → time, see `claimEmailSlot`), so two comments at once or two servers still send one email. They use the `notification_activity` template; announcements use `announcement` (both from `npm run db:seed-notification-emails`; before it has run, the plain `notification` template stands in).

**Confession reactions** tell the author "People are supporting your confession" at most once every 4 hours per confession, and never say who reacted.

**The rules:**
- **The in-app list always keeps every notification.** The switches only stop the phone buzzing or the email arriving, so nothing is lost by muting.
- **Crisis alerts and account/security notices (`CRISIS_ALERT`, `SYSTEM`) can't be muted**, because someone may be in danger or the account may be at risk.

**How it works:**
- Settings are stored as `User.notificationPrefs`. Null means everything is on.
- `wantedBy(userIds, type, channel)` (`src/lib/notification-prefs.ts`) filters the recipients with one query. It is used:
  - for every push sent from `notifications.ts`;
  - for the direct-message push;
  - for the notice emails in `member-emails.ts` (events, payouts, verification, class reminders and schedule changes, enrolment, help requests, comments, confessions, announcements).
- A notification is emailed when its caller passes `email: { label, throttle? }` to `createUserNotification` / `createManyUserNotifications` (`notifyCommentReply` always does, throttled).

## Announcements

**Admin → Announcements** (needs the new permission `members.announce`). Super Admins have it, and the General Admin role gets it in this release's migration.

**Writing one:**
- A title (3–120 characters) and a message (3–1000).
- An optional link: a page on the site, or an https link.
- An audience: everyone, teachers, first responders, organisations, parents, or students. The form shows how many members each audience reaches right now.

**What happens when it's sent:**
- It arrives as an in-app notification and a push (type `ANNOUNCEMENT`). Members can mute the push under "Announcements".
- It is sent in batches of 1000.
- It is also emailed (template `announcement`) to the members of the audience who allow announcement emails and have a confirmed address: in the background, 50 members at a time, one send every 0.6 seconds, so the email provider's rate limit holds. Each attempt is in the email log.
- It is kept in the announcement history and recorded in the audit log (`ANNOUNCEMENT_SENT`).
- Banned words are refused.
- The same title from the same admin within 10 minutes is refused, so a double click doesn't send it twice.

## Class reminders

Members get the reminders for every class of a published course:
- the day before;
- an hour before.

**Who gets them:**
- everyone enrolled (a child's reminder goes to the parent);
- the teacher.

The reminder includes the time in the teacher's time zone. Day-before reminders are also emailed, unless the member muted Education emails.

**How it runs:**
- It runs in the same five-minute loop as event reminders (`src/lib/event-reminders.ts`), so it needs no cron job.
- Each class is claimed in the database (`dayReminderAt`, `hourReminderAt`) before anyone is told. Two servers, or a restart, never send the same reminder twice.

## API

Types are in `docs/api-types.ts` under the namespace `NotificationSettings`.

| Method | Path | Who | What |
|---|---|---|---|
| GET / PUT | `/api/user/settings/notifications` | Member | My push and email settings by group |
| GET | `/api/admin/announcements` | `members.announce` | History and audience sizes |
| POST | `/api/admin/announcements` | `members.announce` | Send one |

## Tests

`scratchpad/m6/notif_tests.py` runs 23 checks against the local server, all passing.

**Preferences**
- Everything is on by default.
- Email exists only for groups that send email.
- Muting is saved; unknown keys are ignored.

**Filtering** (checked directly)
- Muted social push skips that member.
- Crisis alerts and system notices can't be muted.
- Muted events email skips that member.

**Class reminders**
- A class 30 minutes away reminds the student and the teacher exactly once.

**Announcements**
- A Rescue Admin gets 403.
- The audience sizes are right.
- A too-short message and a `javascript:` link are refused.
- An announcement to students reaches the student and not the other member.
- Sending twice is refused.
- The history lists it.

## Not done

- **Notification digests:** there is still only the existing daily email digest.
- **Scheduled announcements:** not possible; announcements go out immediately.
- **Quiet hours:** there are no quiet hours for push.
