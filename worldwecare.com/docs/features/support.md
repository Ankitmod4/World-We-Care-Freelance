# Support: tickets, complaints, payment disputes and appeals

Requirement module 6 (Worldwecare New Requirement.pdf, "Finance, notifications, reports and security"). The audit had support tickets, complaints, disputes and appeals as **missing**: the contact page was only an email link.

## What members can do

From **Help & support** (`/support`, or the app menu), a member opens a request of one of four kinds:

| Kind | For | Needs |
|---|---|---|
| `SUPPORT` | "I need help with…" | a topic |
| `COMPLAINT` | about a member, a teacher, a course or the service | a topic |
| `DISPUTE` | a payment, refund or payout | a topic, and optionally one of their own payments |
| `APPEAL` | a moderation decision against them | the decision |

Topics: account, payment, refund, payout, course, safety, content, technical, other.

**The conversation:**
- Each request gets a short reference like **T-7K2M9Q**. It has no 0, O, 1 or I, so it can be read out on the phone.
- The request is a conversation. The member is notified of every team reply (`SUPPORT_UPDATE`) and sees unread replies.
- Replying to a resolved request reopens it.
- The member can close it themselves ("This is sorted").
- A member can have at most 10 open requests.

**Appeals:** only real decisions can be appealed. `GET /api/user/support/appealable` lists the decisions taken on the member's own content or account:
- a removed post;
- a removed or rejected confession;
- being blocked from the Confession Wall;
- a removed help request;
- a course that was sent back or taken down;
- a turned-down or suspended verification;
- going live being switched off.

An appeal must name one of them. There can be only one open appeal per decision. Resolving or closing the appeal frees the decision for a new one.

Payment disputes may name one of the member's own payments, given or received, and only one open dispute per payment.

## What the team does

**Admin → Support** (`/admin/support`, app: Admin → Support):
- **Queue:** active, open, waiting for the member, resolved, closed or all. It can be filtered by kind, by assignee (mine, unassigned) and by search (ref, subject, member name or email). Urgent requests come first, then the ones that have waited longest.
- **A ticket:** the conversation, plus a member card (status, member since, other requests).
  - A link to what the ticket is about: the removed content, the course, the verification, the member's page or the payment.
  - The history of status, priority and assignment changes, all in the audit log.
- **Reply:** shown to the member as "*first name* from World We Care", never the admin's full name or email. A reply sets the ticket to waiting for the member, or resolves it with "Send and resolve". Answering an unassigned ticket assigns it to whoever answered.
- **Staff note:** never shown to the member, not even in their data export.
- **Status, priority and assignee:** the assignee is notified, and the member is told when their request is resolved or closed.

**Who sees what:**
- Customer Support Admins (`support.manage`) see everything.
- Finance Admins (`finance.donations`) see and answer **payment disputes only**, so the team that can refund is the one that answers.
- New tickets notify the support team (`SUPPORT_TICKET`). Disputes also notify the Finance team.
- The admin dashboard shows how many requests are waiting.

Appeals are answered in the ticket. The decision itself is changed on its own admin page (restore the post, reinstate the verification, and so on), so the action lands in that page's history too.

## Account deletion and data export

**When an account is deleted:** its tickets and messages go with it.

**Data export:** it includes the member's requests and the replies, without staff notes.

## API

Types are in `docs/api-types.ts` under the namespace `Support`.

| Method | Path | Who | What |
|---|---|---|---|
| GET | `/api/user/support/tickets` | Member | My requests, with `unread` |
| POST | `/api/user/support/tickets` | Member | Open a request |
| GET | `/api/user/support/tickets/[id]` | Member (own) | The conversation (id or ref); marks replies read |
| POST | `/api/user/support/tickets/[id]/messages` | Member (own) | Reply (reopens a resolved one) |
| POST | `/api/user/support/tickets/[id]/close` | Member (own) | Close |
| GET | `/api/user/support/appealable` | Member | Decisions I can appeal |
| GET | `/api/admin/support/tickets` | `support.manage` / `finance.donations` (disputes) | Queue with counts and agents |
| GET / PATCH | `/api/admin/support/tickets/[id]` | same | Ticket / status, priority, assignee |
| POST | `/api/admin/support/tickets/[id]/messages` | same | Reply or staff note |

## Screens

| Where | Website | App |
|---|---|---|
| Members | `/support`, `/support/new`, `/support/[id]`; "Open a support request" on the contact page; "Help & support" in the menu | Menu → Help & support |
| Team | `/admin/support`, `/admin/support/[id]`; sidebar → Support; dashboard | Admin → Support |

## Tests

`scratchpad/m6/support_tests.py` runs 40 checks against the local server, all passing:

**Opening a request**
- A topic is required and the subject has a minimum length.
- A request gets a ref and is readable by its ref.
- Another member can't read it.

**Team access**
- A Rescue Admin gets 403.
- The support team is notified.
- A Finance Admin can't open a non-dispute ticket.

**Replies and staff notes**
- A staff note doesn't change the status and is never shown to the member.
- A team reply sets waiting-for-member and assigns the ticket to whoever answered.
- The team is shown by first name only.
- The member sees the reply as unread, gets a notification, and the reply becomes read once opened.

**Status and assignment**
- A member reply reopens the ticket.
- Priority and resolve changes are logged.
- A ticket can't be assigned to a non-support admin.
- A reply reopens a resolved ticket, and a closed ticket refuses replies.

**Appeals**
- At first there is nothing to appeal, and an appeal against a made-up decision is refused.
- Switching off going live makes it appealable.
- Only one open appeal per decision.
- The admin sees where to act, and resolving the appeal frees the decision.

**Disputes**
- A dispute about someone else's payment is refused.
- A dispute is created.
- A Finance Admin sees only disputes, is notified, and can answer.

**Other**
- Dashboard count.
- The export leaves out staff notes.
- Deleting the account deletes its tickets.

## Not done

- **Attachments:** there are no attachments on tickets. Members describe the problem in text.
- **Email:** replies by email aren't possible; replies happen in the app or on the site.
- **Banned members:** a banned member can't sign in, so they can't appeal a ban through a ticket. The contact email stays the way to do that.
