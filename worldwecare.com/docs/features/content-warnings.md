# Content warnings and the age limit

Requirement "Raw and uncensored content - Safety and Legal Considerations" (Worldwecare New Requirement.pdf). It lists content warnings, age restrictions and reporting tools among the safety measures. Questions 4.1 and 4.2 in `questionsForRobert.md` aren't answered yet, so this is built on our suggestion, and Robert's lawyer can change the rules later. The wording of the content policy itself is still for the lawyer.

## What it does

**Posts, live broadcasts and help requests** (Rescue and First Responders) can carry a **content warning**: "This may show injury, violence or death."

**Who adds the warning:**
- **The author** ticks it when posting or going live, and can add or remove it later.
- **First Responders broadcasts** start with it ticked. Admins can change this per live category ("New broadcasts start with a content warning").
- **A moderator** can add it to anything. It is then **locked**: the author can't remove it, and is told why. A moderator can remove it again, which unlocks it.

**How it's shown:**

| Viewer | What they see |
|---|---|
| Signed out | "Sign in to see this. Members are 18 or over." The photos, video and the live player aren't sent at all, only the text. |
| A member who chose "Warn me first" (the default) | The photo, video or player is blurred behind "Sensitive content: tap to view" |
| A member who chose "Show it straight away" | Shown as normal, with a small "Sensitive" label |
| A member who chose "Don't show it" | Left out of feeds and lists (the home feed, live now, help requests). Opened from a link, it's behind the warning. |
| The author | Their own content is always shown as normal |

Members choose under **Settings → Sensitive content**.

## The age limit

Our terms already say account holders must be **18 or over**, and children take part in Education only through a parent's account (education.md, question 5.3). Signing in is therefore the age check: **sensitive photos, videos and broadcasts are only shown to signed-in members**. A signed-out visitor gets the text and a "Sign in" prompt, and the server doesn't send the media.

This doesn't stop someone opening an image's address if they already have it: uploads are public files. The age limit covers what the site and app show.

## Moderation

| Content | Who can add or remove the warning |
|---|---|
| Posts | `community.posts` (Community Moderator, General Admin) |
| Live broadcasts | `live.moderate` (Live Streaming Moderator) |
| Help requests | `rescue.manage` for Rescue, `responders.manage` for First Responders |

Every change is in the audit log (`CONTENT_MARKED_SENSITIVE`, `CONTENT_UNMARKED_SENSITIVE`) with the optional reason. When a warning is added, the author gets a notification that includes the reason.

## API

Types are in `docs/api-types.ts` under `ContentWarnings`, plus `sensitive`, `sensitiveLocked` and `contentGate` on `Feed.FeedPost`, `MessagingLive.LiveStreamCard` and `Cavalry.AidRequestCard`.

| Method | Path | Who | What |
|---|---|---|---|
| GET / PUT | `/api/user/settings/sensitive-content` | Members | `{pref: "WARN" \| "SHOW" \| "HIDE"}` |
| PUT | `/api/user/content/sensitive` | The author | `{kind: "post" \| "stream" \| "aid", id, sensitive}`; 403 to remove a locked warning |
| PUT | `/api/admin/content/sensitive` | See the table above | `{kind, id, sensitive, reason?}`; adding locks it |
| POST | `/api/user/posts`, `/api/user/live`, `/api/user/cavalry/requests` | Members | Now take `sensitive` (live: defaults to the category's `sensitiveDefault`) |
| PATCH | `/api/user/cavalry/requests/[id]` | The author | `sensitive` (403 to untick a locked one) |
| PATCH | `/api/admin/live-categories/[id]` | `live.moderate` | `sensitiveDefault` |

`contentGate` on each item: `NONE` show as normal, `WARN` blur behind "tap to view", `SIGN_IN` signed out (media left out).

Source: `src/lib/sensitive.ts`, with the gate applied in `posts-feed.ts`, `live-streams.ts` and `aid-requests.ts`.

## Tests

`scratchpad/m7/cw_tests.py` runs against the local server:
- the setting: default WARN, unknown values refused, sign-in required;
- posts: signed out gets SIGN_IN without the photo; members get WARN with the photo; the author sees NONE; HIDE leaves it out of the feed, but opening it directly gives WARN; SHOW gives NONE with the label;
- only the author can change their warning, and can't remove a locked one; the moderator's change is locked, the author is told, and it's in the audit log;
- help requests: the same gates, the photo left out when signed out, HIDE leaves them out, and only the section's admin can lock one;
- live: First Responders starts with the warning; signed out gets SIGN_IN; HIDE leaves the stream out of "live now"; only `live.moderate` can change it.

## Not done

- **Hiding the files themselves.** Uploaded photos are public files. Making sensitive ones private would mean moving uploads behind signed links, like learning material.
- **Automatic detection** of graphic images. Warnings come from authors, category defaults and moderators.
- **Other content types** (Confession Wall, events, chat) have no warning yet. They are text-first, and moderation and reports cover them.
- **The final rules** (question 4.1–4.3) and the content policy text are for Robert and his lawyer.
