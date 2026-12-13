# Security: suspensions and the audit log

Requirement module 6 (Worldwecare New Requirement.pdf, "Security").

The audit had two gaps here:
- Suspension was **partial**: there was only "deactivate" and a permanent ban, with no time-limited suspension.
- The audit log could be read by Super Admins only.

## Time-limited suspension

On a member's admin page, **Suspend** takes a number of days (1–365) and a reason. The reason is required.

**What happens:**
- The member is signed out on every device (their sessions are revoked, and their push tokens are removed).
- Sign-in is refused until the date. The message says until when and why, and suggests contacting support.
- It **lifts by itself** when the date passes, with no job or cron. Every sign-in and session check compares the date.
- **Their content stays up.** That is the difference from a ban, which removes them for good.

**Undoing it, and the record:**
- An admin can end a suspension early.
- Both actions are in the audit log (`USER_SUSPENDED`, `USER_UNSUSPENDED`), and in the member's own activity history.
- The members list has a **Suspended** filter.

**Who can do it:** `members.manage`, the same as banning and deactivating.

**Appeals:** a suspended member can't sign in, so they can't open an appeal ticket while suspended. The sign-in message points them to support by email instead.

## Audit log

**Admin → Audit log** records what every admin did, and when.

**Who can read it:** anyone with the new permission **See the audit log** (`system.audit`). Super Admins and General Admins have it. Before, it was Super Admins only.

**Filters:**
- admin;
- action;
- date range;
- member (only actions on one member), with a link from each member's page;
- search through reasons and member names or emails.

**Read-only:** nothing in the viewer can change or delete an entry.

## API

| Method | Path | Who | What |
|---|---|---|---|
| POST | `/api/admin/users/[id]/status` | `members.manage` | Now also `{action: "suspend", days, reason}` and `{action: "unsuspend"}` |
| GET | `/api/admin/users?status=suspended` | `members.view` | Suspended members |
| GET | `/api/admin/audit-log?adminId=&action=&targetUserId=&q=&from=&to=&page=` | `system.audit` | The log |

## Tests

`scratchpad/m6/sec_tests.py` runs 15 checks against the local server, all passing.

**Suspension**
- A reason and a valid number of days are required.
- Suspending signs the member out of the session they're already in.
- Sign-in is refused with the date and the reason, and without checking the password, so the message reveals nothing about it.
- The suspended filter lists them.
- After the suspension is ended, they can sign in again.

**Audit log**
- A Community Moderator can't read it.
- A General Admin can, filtered by member, by reason search, and by email together with the action.
- Super Admins still can.
