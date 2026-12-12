# Confession Wall

## Module overview

The Confession Wall is where members share things they would not put on their own profile: personal experiences, worries, opinions and real incidents. Robert's requirement covers:
- anonymous posting;
- a dedicated feed;
- comments, reactions and reports;
- moderation;
- protecting anonymous members while still letting the team investigate serious misuse.

The wall existed once and was removed; its tables survived. This module rebuilds it on the same tables with new rules.

**What a member can do**

- Post a confession. It is anonymous by default; they can choose to post with their name. A confession can have one photo or one video, and a category (required when categories exist).
- Read the wall:
  - search;
  - filter by category;
  - sort by New, Top (most reactions) or Most discussed;
  - "My confessions", which shows their own at every status.
- React with the site's six reactions, and comment (also anonymously), with one level of replies.
- Edit the text or category of their own confession while it is waiting or live, and delete their own confessions and comments.
- Report a confession or a comment.

**Source files**

| File | Purpose |
|---|---|
| `src/lib/confessions.ts` | Member side: posting rules, feed, edit, delete, reactions |
| `src/lib/confession-comments.ts` | Comments, replies and comment reactions |
| `src/lib/confession-reports.ts` | Filing reports, the report queue |
| `src/lib/confessions-admin.ts` | Moderation: queue, decisions, comment removal, author reveal, posting block, settings |
| `src/lib/post-categories.ts` | Confession categories (shared with gratitude, separate table) |
| `prisma/schema.prisma` | `confessions`, `confession_comments`, `confession_supports`, `confession_comment_reactions`, `confession_categories`, `confession_reports` (migration `20261215000000_confession_wall`) |

**Who moderates:** the `confessions.moderate` permission (built-in role: Confession Moderator), or a Super Admin. Nobody else, including the Community Moderator, can see the queue or the confession reports.

## Decisions taken without Robert's answer

Robert has not answered the Confession Wall questions in `questionsForRobert.md` yet. We used our own suggestions. Each one can be changed without rebuilding.

| Question | What we built | How to change it |
|---|---|---|
| 2.1 Can admins see who posted anonymously? | Only once that confession or comment has been reported, only with a written reason, and every look is in the audit log and the confession's history | `revealConfessionAuthor` in `confessions-admin.ts` |
| 2.2 Approve before publishing? | Option C: confessions appear at once, but any with a banned word wait for a moderator. A setting holds **every** confession instead (option B) | Admin → Confessions → "Hold every new confession for review" (`confessions.requireApproval`) |
| 2.3 Naming people | Not blocked by the software. The composer reminds members not to name private individuals or share personal details; public institutions are fine. Breaches are handled by reports and removal | Composer text, or a rule in the content policy |
| 2.4 Launch categories | Personal, Family, Work, School, Health, Injustice, Gratitude, Other, created by the migration only on a wall with no categories | Admin → Confessions → Categories |

The legal content policy for this wall (what counts as defamation, what is reported to the authorities) still needs Robert's lawyer.

## Statuses

```
new ──clean──────────────▶ APPROVED ──remove──▶ REMOVED ──restore──▶ APPROVED
new ──banned word / approval on──▶ PENDING ──approve──▶ APPROVED
                                   PENDING ──reject───▶ REJECTED ──approve──▶ APPROVED
```

| Status | Who sees it | Member can |
|---|---|---|
| `PENDING` | The author (with `heldReason`: `WORDS` or `REVIEW`) and moderators | Edit, delete |
| `APPROVED` | Everyone signed in | Edit, delete |
| `REJECTED` | The author (with the reason) and moderators | Delete |
| `REMOVED` | The author (with the reason) and moderators | Delete |

- **Edits are checked again.** If the new text has a banned word, or approval is switched on, the confession goes back to `PENDING` and moderators are told. If a held confession is edited so the banned word is gone (and approval is off), it goes up at once.
- **Text is masked when read**, as everywhere on the site, so a word added to the banned list later is hidden in old confessions too. Moderators see the original text.
- **The author is told** (notification type `CONFESSION_UPDATE`) when their confession is approved, rejected, removed or restored, when someone comments on it, and when they are blocked from the wall.

## Anonymity

- `authorId` is always stored, for accountability.
- Anonymous confessions and comments never carry an author id or name in any member response, and none in the moderators' lists or detail.
- Blocking a member (Settings → Blocked) hides their named confessions and comments; their anonymous ones stay, because hiding those would reveal who wrote them.
- **Revealing the author** (`POST /api/admin/confessions/reveal`):
  - works only on an anonymous confession or comment that has at least one report;
  - needs a reason of 10 characters or more;
  - is logged as `CONFESSION_AUTHOR_REVEALED` with the moderator, the reason and the target;
  - is shown in the confession's history to every other moderator.
- **Decisions on a confession are logged without the author's id**, so reading the audit log does not reveal who wrote an anonymous confession. The reveal and block entries do record the member, because that is what they are about.

## Blocking a member from the wall

A moderator can block the author of a confession or comment from posting and commenting on the wall, from that post's page and without revealing who they are. The member is told and sees a notice instead of the composer; reading is unaffected. A moderator can unblock from the same page. Stored on the user as `confessionsBlockedAt` and `confessionsBlockedReason`. Both actions are logged.

## Reports

- Members report a confession or a comment with the usual reasons (spam, harassment, hate speech, self-harm, adult content, misinformation, off-topic, other) and optional notes.
- A member can't report their own post. A second report while the first is open counts as a duplicate.
- Reports go to the wall's **own** queue (`confession_reports`), not the shared "Other reports" queue, so Confession Moderators handle them without community-moderation rights. Confession Moderators are notified (`CONFESSION_REPORTED`).
- Each report keeps a copy of the words as they were, so a report still makes sense if the author edits or deletes the post.
- Closing a report:
  - **dismiss**: nothing is wrong;
  - **resolve**: dealt with;
  - **resolve and take down**: removes the confession or comment and closes every other open report on it.
- Reporters are told the outcome.

## Comments

- Comments post at once (no approval) and are masked for banned words when read.
- One level of replies.
- A moderator removes a comment softly: it and its replies disappear from the thread, but stay for moderators and can be restored. The comment count only counts visible comments.

## Member API

Every endpoint needs a signed-in member. Types: `Confessions` namespace in `docs/api-types.ts`.

| Method | Path | What it does |
|---|---|---|
| GET | `/api/user/confessions?cursor=&category=<slug>&q=&sort=new\|top\|discussed&mine=1` | The wall. Also returns `wall: { canPost, requireApproval }` |
| POST | `/api/user/confessions` | `{ body, isAnonymous?, categoryId?, imageUrl?, videoAssetId? }` → 201 `{ item }`. `item.status` says whether it is live or waiting |
| GET | `/api/user/confessions/[id]` | One confession (live, or your own at any status) |
| PATCH | `/api/user/confessions/[id]` | `{ body?, categoryId? }`: your own, while waiting or live |
| DELETE | `/api/user/confessions/[id]` | Your own |
| POST | `/api/user/confessions/[id]/react` | `{ type? }`: leave, change or take back a reaction |
| GET / POST | `/api/user/confessions/[id]/comments` | The thread / `{ body, isAnonymous?, parentId? }` |
| DELETE | `/api/user/confessions/comments/[commentId]` | Your own comment (its replies go too) |
| POST | `/api/user/confessions/comments/[commentId]/react` | Comment reaction |
| POST | `/api/user/confessions/[id]/report` | `{ reason, notes? }` |
| POST | `/api/user/confessions/comments/[commentId]/report` | `{ reason, notes? }` |
| GET | `/api/public/confession-categories` | Active categories with the number of live confessions in each |

## Admin API

Every endpoint needs `confessions.moderate`.

| Method | Path | What it does |
|---|---|---|
| GET | `/api/admin/confessions?status=&q=&category=&page=&perPage=` | The queue. `status`: `PENDING` (default, oldest first), `REPORTED` (has open reports), `APPROVED`, `REJECTED`, `REMOVED`, `ALL`. Returns `counts` for each |
| GET | `/api/admin/confessions/[id]` | Detail: the confession, every comment (removed ones too), reports, history, `authorBlocked`, `canReveal`, `allowedActions` |
| POST | `/api/admin/confessions/[id]/decision` | `{ decision: approve\|reject\|remove\|restore, reason? }`. Remove needs a reason. 409 if another moderator acted first |
| POST | `/api/admin/confessions/comments/[commentId]` | `{ action: remove\|restore, reason? }`. Remove needs a reason |
| POST | `/api/admin/confessions/reveal` | `{ targetType, targetId, reason }` → `{ author }`. Reported anonymous posts only; logged |
| POST | `/api/admin/confessions/block` | `{ targetType, targetId, blocked, reason? }`. Blocking needs a reason |
| GET | `/api/admin/confessions/reports?status=OPEN\|RESOLVED\|DISMISSED&page=` | The report queue |
| POST | `/api/admin/confessions/reports/[id]` | `{ action: resolve\|dismiss, resolution?, takeDown? }` |
| GET / PUT | `/api/admin/confessions/settings` | `{ requireApproval }` |
| GET / POST | `/api/admin/confession-categories` | List / create |
| PATCH / DELETE | `/api/admin/confession-categories/[id]` | Edit, hide or delete (confessions under a deleted one become uncategorised) |

The dashboard (`GET /api/admin/dashboard`) adds `queues.confessions` (waiting) and `queues.confessionReports` (open reports).

## Screens

| Where | Website | App |
|---|---|---|
| Member | `/confessions`, `/confessions/[id]`, `/confessions/category/[slug]`; header and mobile menu | Menu → Confessions; `confessions`, `confessions/new`, `confessions/[id]` |
| Admin | `/admin/confessions`, `/admin/confessions/[id]`, `/admin/confessions/reports`, `/admin/confessions/categories`; sidebar → Confessions; dashboard "Needs your attention" | Admin home → Confessions; queue, detail, reports; categories |

## Account deletion and data export

- Deleting an account deletes the member's confessions, comments and reactions.
- Their reports stay, without their name.
- Reports **about** them lose the link to them. Closed reports also lose the copied words; open ones keep them until a moderator has dealt with them.
- The data export includes their confessions, comments, reactions and the reports they filed. It never includes the authors of what they reported.

## Tests

`conf_tests.py` ran against a local server; all 80 checks passed. They covered:
- permissions: a Finance Admin is refused, and only Confession Moderators are notified;
- the seeded categories;
- the category requirement;
- clean confessions going live and banned words holding them;
- anonymity in member and moderator responses;
- search, sort, category and "mine";
- re-checking edits;
- reactions;
- anonymous comments, replies and notifications;
- duplicate and self reports;
- the REPORTED filter;
- every reveal rule and its audit entries;
- taking a comment down from a report (replies hidden, count recounted, restore);
- removing and restoring a confession (closes reports, the author sees the reason, can't edit);
- blocking and unblocking;
- the approval setting, reject and approve;
- dismissing a report, and closing it twice;
- a report surviving the author deleting the confession;
- account deletion.

## Not done yet

- **Content policy text.** The rules on naming people, threats and illegal content need Robert's lawyer (requirement "Raw and uncensored content").
- **No automatic detection of personal details** (phone numbers, addresses). It is left to reports for now.
- **No appeal flow** for a removed confession or a blocked member. This is planned with support tickets and appeals (module 6).
- **No "Translate" button on confessions or their comments.** `src/lib/content-kinds.ts` has no confession kinds yet; adding them (and the server look-ups) would turn it on.
- **Blocking from a comment** works in the API, but the screens only offer it for the confession's author, because the detail doesn't say whether a commenter is already blocked.
- **The website and app home feeds do not show confessions.** They live on their own wall, as Robert asked.
