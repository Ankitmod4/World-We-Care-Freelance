/**
 * Everything a member can do to their own account.
 *
 * Three rules run through this file:
 *
 *  1. ANYTHING THAT CHANGES HOW YOU GET IN NEEDS THE CURRENT PASSWORD.
 *     Changing the email or the password are both account takeovers if
 *     a borrowed session can do them unchallenged — a phone left
 *     unlocked on a table is the realistic threat, not a hacker.
 *  2. A NEW EMAIL IS CONFIRMED FROM THE NEW EMAIL, never trusted from
 *     the form. Until that happens it lives in `pendingEmail` and the
 *     account still signs in with the old one.
 *  3. DESTRUCTIVE THINGS SAY WHAT THEY DID. Deletion returns counts,
 *     so the caller can tell the person what actually went, rather
 *     than a shrug and a redirect.
 */

import { prisma } from "./db";
import { hashPassword, verifyPassword } from "./password";
import { confirmError, emailError, passwordError } from "./signup-rules";
import { consumeToken, sendEmailChangeEmail } from "./verification";
import { sendEmailChangedAlert } from "./member-emails";
import { deletePost, postImageUrls } from "./posts-write";
import { discardVideo } from "./video-status";
import { deleteMediaByUrls, deleteUnusedFilesOf, extractLocalImageUrls } from "./media";
import { THEMES, parseAppearanceMode, parseTone } from "./theming";
import { isProfileBackground } from "./profile-backgrounds";
import { recountCounters } from "./recount";
import { removeAllPushTokens } from "./push";
import { refreshPreview } from "./dm";
import { recountPostComments, recountReplies } from "./comments";
import { AUTHOR_DELETED, keepOriginalWords } from "./evidence";
import { deleteAllVerificationFiles } from "./verifications";
import { aidBeforeAccountDelete } from "./aid-requests";
import { educationBeforeAccountDelete } from "./courses";

/* ── email ───────────────────────────────────────────────────── */

export async function requestEmailChange(input: {
  userId: string;
  newEmail: string;
  currentPassword: string;
  appUrl: string;
}): Promise<{ ok: true; pendingEmail: string }> {
  const email = input.newEmail.trim().toLowerCase();
  const bad = emailError(email);
  if (bad) throw new Error(bad);

  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { id: true, email: true, displayName: true, passwordHash: true },
  });
  if (!user) throw new Error("Account not found");
  if (!(await verifyPassword(input.currentPassword, user.passwordHash))) {
    throw new Error("That's not your current password.");
  }
  if (email === user.email) {
    throw new Error("That's already your email address.");
  }

  // Checked, but the answer is deliberately vague. Saying "that
  // address belongs to someone else" turns this into the membership
  // oracle that /forgot-password works so hard not to be.
  const taken = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (taken) throw new Error("That address can't be used. Try another.");

  await prisma.user.update({
    where: { id: user.id },
    data: { pendingEmail: email },
  });
  await sendEmailChangeEmail(user, email, input.appUrl);

  return { ok: true, pendingEmail: email };
}

export async function cancelEmailChange(userId: string): Promise<void> {
  await prisma.user.update({ where: { id: userId }, data: { pendingEmail: null } });
  await prisma.verificationToken.updateMany({
    where: { userId, purpose: "EMAIL_CHANGE", usedAt: null },
    data: { usedAt: new Date() },
  });
}

export async function confirmEmailChange(
  token: string,
): Promise<{ ok: boolean; email?: string; userId?: string; error?: string }> {
  const consumed = await consumeToken(token, "EMAIL_CHANGE");
  if (!consumed.ok || !consumed.userId) {
    return { ok: false, error: consumed.error ?? "Invalid or expired link." };
  }

  const user = await prisma.user.findUnique({
    where: { id: consumed.userId },
    select: { id: true, email: true, displayName: true, pendingEmail: true },
  });
  if (!user?.pendingEmail) {
    return { ok: false, error: "There's no pending email change on this account." };
  }

  // Re-check at the moment of the swap. Between the request and the
  // click, someone else may have signed up with that address.
  const taken = await prisma.user.findFirst({
    where: { email: user.pendingEmail, NOT: { id: user.id } },
    select: { id: true },
  });
  if (taken) {
    await prisma.user.update({ where: { id: user.id }, data: { pendingEmail: null } });
    return { ok: false, error: "That address is no longer available." };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      email: user.pendingEmail,
      pendingEmail: null,
      // The new address is proven — it is the one that received this
      // link — so the account is verified, not un-verified.
      emailVerifiedAt: new Date(),
      // The sign-in address changed, so every device signs in again.
      // Someone who took over a session can't ride through the change.
      // The app route re-issues a session for the device that confirmed.
      sessionsValidFrom: new Date(),
    },
  });
  // Tell the old address. If this wasn't the owner, it's how they find out.
  void sendEmailChangedAlert(user, user.email, user.pendingEmail);
  return { ok: true, email: user.pendingEmail, userId: user.id };
}

/* ── password ────────────────────────────────────────────────── */

export async function changePassword(input: {
  userId: string;
  currentPassword: string;
  password: string;
  confirm: string;
}): Promise<{ ok: true; sessionsRevokedAt: Date }> {
  const bad = passwordError(input.password) ?? confirmError(input.password, input.confirm);
  if (bad) throw new Error(bad);

  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { id: true, passwordHash: true },
  });
  if (!user) throw new Error("Account not found");
  if (!(await verifyPassword(input.currentPassword, user.passwordHash))) {
    throw new Error("That's not your current password.");
  }
  if (await verifyPassword(input.password, user.passwordHash)) {
    throw new Error("That's the password you already have.");
  }

  const sessionsRevokedAt = new Date();
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(input.password),
      // Same write, so there is no instant where the password has
      // changed but the old cookies still work. The caller re-issues
      // a cookie for the device doing this, which is why the person
      // changing it doesn't get logged out of their own browser.
      sessionsValidFrom: sessionsRevokedAt,
    },
  });

  await prisma.verificationToken
    .updateMany({
      where: { userId: user.id, purpose: "PASSWORD_RESET", usedAt: null },
      data: { usedAt: new Date() },
    })
    .catch(() => {});

  return { ok: true, sessionsRevokedAt };
}

/* ── preferences ─────────────────────────────────────────────── */

export async function setCountry(userId: string, countryId: string | null): Promise<void> {
  if (countryId) {
    const country = await prisma.country.findFirst({
      where: { id: countryId, isActive: true },
      select: { id: true },
    });
    if (!country) throw new Error("Pick a country from the list.");
  }
  await prisma.user.update({ where: { id: userId }, data: { countryId } });
}

export async function setAnonymousDefault(userId: string, on: boolean): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: { anonymousByDefault: on },
  });
}

/**
 * Colour theme and light/dark.
 *
 * Both are optional and independent — changing one must not silently
 * reset the other, because the two controls are in different places
 * (the palette in Settings, the mode in the menu) and a member who
 * flips to dark from the menu has not said anything about their
 * palette.
 *
 * VALIDATION IS THE POINT OF THIS FUNCTION. `themeId` arrives from a
 * request body and ends up interpolated into a `<style>` tag on every
 * subsequent page, so it is checked against the actual list here and
 * never stored unless it names a real theme. `getTheme()` also falls
 * back safely, which makes this belt and braces — deliberately, since
 * it is the one field in this file whose value reaches the DOM.
 *
 * ALL THREE MODES ARE STORED AS THEMSELVES, "system" included. It
 * used to be collapsed to NULL, which was harmless while NULL and
 * "system" meant the same thing. They no longer do: NULL now means
 * "never chose" and resolves to the app default, so a member who
 * deliberately picked Auto has to be written down as having picked
 * it, or the next page load would quietly move them to dark.
 *
 * The attribute the shell writes is still absent for "system" — that
 * is `appearanceAttribute`'s job at render time, not the column's.
 */
export async function setAppearance(
  userId: string,
  input: {
    colorThemeId?: string | null;
    appearanceMode?: string | null;
    brandTone?: number | null;
    profileBackground?: string | null;
  },
): Promise<void> {
  const data: {
    colorThemeId?: string | null;
    appearanceMode?: string | null;
    brandTone?: number;
    profileBackground?: string | null;
  } = {};

  if (input.colorThemeId !== undefined) {
    const id = typeof input.colorThemeId === "string" ? input.colorThemeId : null;
    if (id !== null && !THEMES.some((t) => t.id === id)) {
      throw new Error("That's not one of the themes.");
    }
    data.colorThemeId = id;
  }

  if (input.appearanceMode !== undefined) {
    const mode = parseAppearanceMode(
      typeof input.appearanceMode === "string" ? input.appearanceMode : null,
    );
    data.appearanceMode = mode;
  }

  if (input.brandTone !== undefined) {
    // parseTone clamps anything out of range back to the default, so a
    // hand-rolled request can't store a step the picker has no swatch
    // for and the contrast check has never seen.
    data.brandTone = parseTone(input.brandTone);
  }

  if (input.profileBackground !== undefined) {
    const id = input.profileBackground;
    if (id !== null && !isProfileBackground(id)) {
      throw new Error("That's not one of the profile backgrounds.");
    }
    data.profileBackground = id;
  }

  if (Object.keys(data).length === 0) return;
  await prisma.user.update({ where: { id: userId }, data });
}

/* ── leaving ─────────────────────────────────────────────────── */

/**
 * Deactivate — reversible, and nothing is destroyed.
 *
 * `isActive: false` makes `getCurrentUser` hydrate as null, and
 * stamping the session cut-off drops every device at once rather than
 * leaving the account half-usable on whichever phone it was open on.
 */
export async function deactivateAccount(userId: string): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: { isActive: false, sessionsValidFrom: new Date(), selfDeactivatedAt: new Date() },
  });
  // A frozen account gets no pushes on any device.
  await removeAllPushTokens(userId);
}

export interface DeleteAccountResult {
  posts: number;
  comments: number;
  gratitude: number;
  messages: number;
  chatMessages: number;
}

/**
 * Delete — and mean it.
 *
 * The schema was built so that hard-deleting a user does NOT take
 * their content with it: `Post.authorId` and friends are
 * `onDelete: SetNull`, which would leave a feed full of posts still
 * carrying the person's name. So staff deleting a member come through
 * here too, not just members deleting themselves.
 *
 * So the content is removed explicitly, in dependency order, before
 * the row goes. The split is deliberate:
 *
 *   REMOVED — what is theirs and personal: posts, comments,
 *   gratitude entries, direct messages, chat messages,
 *   and every uploaded file behind them.
 *
 *   DETACHED — contributions to shared resources: a place they
 *   submitted, an event they hosted, a petition they started, a report
 *   they filed. Deleting a food bank listing because the person who told
 *   us about it left would punish everyone who still needs it. Those
 *   lose the link to the person, and their name and photo.
 *
 *   KEPT, for now — anything with an open report, hidden from everyone
 *   but the moderators. Leaving must not be a way out of one. See
 *   lib/evidence.
 *
 *   KEPT — donations and payouts. They are financial records.
 *
 * Anything not in either list is cascaded by the database.
 */
/**
 * Delete every comment this person left, and put the cached counts on
 * the things they commented on back in step with reality.
 *
 * The parent ids are collected BEFORE the delete, because afterwards
 * nothing is left to say which threads shrank. Each parent is then
 * recounted rather than decremented, matching how the rest of the
 * codebase maintains these numbers.
 *
 * The status filters below are not decoration: posts, articles and
 * clips all count only PUBLISHED comments, so a recount that ignored
 * status would quietly fold moderator-removed comments back into the
 * number.
 *
 * Returns the number of post comments removed — the figure the caller
 * reports back to the person.
 */
async function deleteCommentsAndRecount(userId: string): Promise<{ count: number }> {
  const uniq = (v: string[]) => [...new Set(v)];

  const [postIds, articleIds, clipIds] = await Promise.all([
    prisma.postComment
      .findMany({ where: { authorId: userId }, select: { postId: true } })
      .then((r) => uniq(r.map((x) => x.postId)))
      .catch(() => [] as string[]),
    prisma.articleComment
      .findMany({ where: { authorId: userId }, select: { articleId: true } })
      .then((r) => uniq(r.map((x) => x.articleId)))
      .catch(() => [] as string[]),
    prisma.clipComment
      .findMany({ where: { authorId: userId }, select: { clipId: true } })
      .then((r) => uniq(r.map((x) => x.clipId)))
      .catch(() => [] as string[]),
  ]);

  // What was reported is copied into the report first. Deleting a
  // comment takes its replies, so those are included.
  const mineOrUnderMine = { OR: [{ authorId: userId }, { parent: { authorId: userId } }] };
  await keepOriginalWords("POST_COMMENT", await prisma.postComment.findMany({ where: mineOrUnderMine }), "deleted");
  // Their replies under other people's comments: those comments' reply counts drop.
  const repliedTo = await prisma.postComment
    .findMany({ where: { authorId: userId, parentId: { not: null } }, select: { parentId: true } })
    .then((r) => [...new Set(r.map((x) => x.parentId!))])
    .catch(() => [] as string[]);
  await keepOriginalWords("ARTICLE_COMMENT", await prisma.articleComment.findMany({ where: mineOrUnderMine }), "deleted");
  await keepOriginalWords("CLIP_COMMENT", await prisma.clipComment.findMany({ where: mineOrUnderMine }), "deleted");

  const comments = await prisma.postComment.deleteMany({ where: { authorId: userId } });
  await Promise.all(
    [
      prisma.articleComment.deleteMany({ where: { authorId: userId } }),
      // Replies to their comments go by cascade; their own likes on
      // other people's comments have to be named.
      prisma.clipComment.deleteMany({ where: { authorId: userId } }),
      prisma.clipCommentLike.deleteMany({ where: { userId } }),
    ].map((q) => q.catch(() => undefined)),
  );

  // These lists are short — the threads one person took part in, not
  // the whole table.
  await Promise.all(
    [
      ...postIds.map((id) => recountPostComments(id)),
      ...repliedTo.map((id) => recountReplies(id)),
      ...articleIds.map(async (id) =>
        prisma.article.update({
          where: { id },
          data: {
            commentCount: await prisma.articleComment.count({
              where: { articleId: id, status: "PUBLISHED" },
            }),
          },
        }),
      ),
      ...clipIds.map(async (id) =>
        prisma.clip.update({
          where: { id },
          data: {
            commentCount: await prisma.clipComment.count({
              where: { clipId: id, status: "PUBLISHED" },
            }),
          },
        }),
      ),
    ].map((q) => q.catch(() => undefined)),
  );

  return { count: comments.count };
}

/**
 * "Sam Lee commented on your post", with the comment quoted below it, in
 * other people's bells. Those rows hold a name and no id, so they are
 * only removed when no other member's name could be the one meant.
 * Call it once the account is gone.
 */
async function forgetInNotifications(displayName: string): Promise<void> {
  const name = displayName.trim();
  if (!name) return;
  // LIKE wildcards, which Prisma passes straight through.
  const like = `${name} `.replace(/[\\%_]/g, "\\$&");
  const namesake = await prisma.user.count({
    where: { OR: [{ displayName: name }, { displayName: { startsWith: like } }] },
  });
  if (namesake) return;
  const rows = await prisma.userNotification.findMany({
    where: { title: { startsWith: like } },
    select: { id: true, title: true },
  });
  const ids = rows.filter((n) => n.title.startsWith(`${name} `)).map((n) => n.id);
  if (ids.length) await prisma.userNotification.deleteMany({ where: { id: { in: ids } } });
}

/** The name left on an event or petition whose creator has gone. */
const FORMER_MEMBER = "A former member";

export async function deleteAccount(userId: string): Promise<DeleteAccountResult> {
  // 0. WHOSE COUNTERS THIS DELETION IS ABOUT TO BREAK.
  //
  //    Everything below — plus the PostLike / PostSave rows the
  //    User cascade takes in step 10 — belongs to OTHER PEOPLE'S
  //    posts, clips, rooms and campaigns. Deleting them silently left
  //    every one of those counters too high, forever. This was the one
  //    thing `deleteAccount` never cleaned up, and nothing anywhere
  //    else corrected it.
  //
  //    The ids have to be read BEFORE the rows go, so they are
  //    collected here and the recount runs at the very end, once the
  //    children are actually gone. @/lib/recount holds the definition
  //    of every counter, copied from the write path that owns it.
  const counterScope = new Map<string, string[]>();
  const note = (model: string, ids: string[]) => {
    if (!ids.length) return;
    counterScope.set(model, [...(counterScope.get(model) ?? []), ...ids]);
  };

  await Promise.all(
    [
      prisma.userFollow.findMany({ where: { followerId: userId }, select: { followingId: true } })
        .then((r) => note("User", r.map((x) => x.followingId))),
      prisma.gratitudeComment.findMany({ where: { authorId: userId }, select: { entryId: true } })
        .then((r) => note("GratitudeEntry", r.map((x) => x.entryId))),
      prisma.postCommentReaction.findMany({ where: { userId }, select: { commentId: true } })
        .then((r) => note("PostComment", r.map((x) => x.commentId))),
      prisma.gratitudeCommentReaction.findMany({ where: { userId }, select: { commentId: true } })
        .then((r) => note("GratitudeComment", r.map((x) => x.commentId))),
      prisma.petitionReaction.findMany({ where: { userId }, select: { petitionId: true } })
        .then((r) => note("Petition", r.map((x) => x.petitionId))),
      prisma.townHeroHeart.findMany({ where: { userId }, select: { heroId: true } })
        .then((r) => note("TownHero", r.map((x) => x.heroId))),
      prisma.postLike.findMany({ where: { userId }, select: { postId: true } })
        .then((r) => note("Post", r.map((x) => x.postId))),
      prisma.postSave.findMany({ where: { userId }, select: { postId: true } })
        .then((r) => note("Post", r.map((x) => x.postId))),
      prisma.articleLike.findMany({ where: { userId }, select: { articleId: true } })
        .then((r) => note("Article", r.map((x) => x.articleId))),
      prisma.articleSave.findMany({ where: { userId }, select: { articleId: true } })
        .then((r) => note("Article", r.map((x) => x.articleId))),
      prisma.articleCommentLike.findMany({ where: { userId }, select: { commentId: true } })
        .then((r) => note("ArticleComment", r.map((x) => x.commentId))),
      prisma.clipLike.findMany({ where: { userId }, select: { clipId: true } })
        .then((r) => note("Clip", r.map((x) => x.clipId))),
      prisma.clipSave.findMany({ where: { userId }, select: { clipId: true } })
        .then((r) => note("Clip", r.map((x) => x.clipId))),
      prisma.clipCommentLike.findMany({ where: { userId }, select: { commentId: true } })
        .then((r) => note("ClipComment", r.map((x) => x.commentId))),
      prisma.themeFollow.findMany({ where: { userId }, select: { themeId: true } })
        .then((r) => note("LibraryTheme", r.map((x) => x.themeId))),
      prisma.gratitudeHeart.findMany({ where: { userId }, select: { entryId: true } })
        .then((r) => note("GratitudeEntry", r.map((x) => x.entryId))),
      prisma.campaignSupport.findMany({ where: { userId }, select: { campaignId: true } })
        .then((r) => note("Campaign", r.map((x) => x.campaignId))),
      prisma.eventRsvp.findMany({ where: { userId }, select: { eventId: true } })
        .then((r) => note("Event", r.map((x) => x.eventId))),
      prisma.placeSave.findMany({ where: { userId }, select: { placeId: true } })
        .then((r) => note("Place", r.map((x) => x.placeId))),
      prisma.petitionSignature.findMany({ where: { userId }, select: { petitionId: true } })
        .then((r) => note("Petition", r.map((x) => x.petitionId))),
      // Rooms they belonged to and rooms they spoke in: memberCount and
      // messageCount are two counters on the same row.
      prisma.chatMembership.findMany({ where: { userId }, select: { roomId: true } })
        .then((r) => note("ChatRoom", r.map((x) => x.roomId))),
      prisma.chatMessage.findMany({ where: { authorId: userId }, select: { roomId: true } })
        .then((r) => note("ChatRoom", r.map((x) => x.roomId))),
    ].map((q) => q.catch(() => undefined)),
  );

  // 1. Posts, one at a time, through the same path the delete button
  //    uses — so the media and video assets go too, with the same
  //    ownership checks. Slower than a deleteMany, and the only way
  //    the files on disk actually leave.
  const posts = await prisma.post.findMany({
    where: { authorId: userId },
    select: { id: true },
  });
  for (const p of posts) {
    await deletePost(userId, p.id).catch(() => {});
  }

  // 2. Comments they left on other people's posts, articles and
  //    clips. Each parent carries a cached commentCount, so every one
  //    that loses a comment here has to be recounted — a deleteMany
  //    does not touch them, and a count that says 4 above a thread of
  //    2 is the drift the rest of the codebase recounts to avoid.
  const comments = await deleteCommentsAndRecount(userId);

  // 3. Their gratitude entries, and what they wrote under other
  //    people's. Comments under either can carry an open report.
  const gratitudeComments = { OR: [{ authorId: userId }, { parent: { authorId: userId } }, { entry: { authorId: userId } }] };
  await keepOriginalWords(
    "GRATITUDE_COMMENT",
    await prisma.gratitudeComment.findMany({ where: gratitudeComments }),
    "deleted",
  );
  await prisma.gratitudeComment.deleteMany({ where: { authorId: userId } });
  const gratitude = await prisma.gratitudeEntry.deleteMany({ where: { authorId: userId } });

  // 4. Conversations. Their own messages go; the other person's stay
  //    in their own inbox, which is theirs and not ours to delete.
  const messages = await prisma.directMessage.deleteMany({ where: { senderId: userId } });
  await prisma.conversationParticipant.deleteMany({ where: { userId } }).catch(() => {});
  // The other person's list shows a copy of the last message. Show the
  // last one that is left, or drop the chat if nothing is.
  const lastWasTheirs = await prisma.conversation.findMany({ where: { lastSenderId: userId }, select: { id: true } });
  for (const { id } of lastWasTheirs) {
    if (!(await refreshPreview(id))) await prisma.conversation.delete({ where: { id } }).catch(() => {});
  }

  // 5. Chatroom messages. Reported ones are hidden, not deleted.
  await prisma.chatMessage.updateMany({
    where: { authorId: userId, reports: { some: { status: "OPEN" } } },
    data: { status: "REMOVED", removedReason: AUTHOR_DELETED, isPinned: false },
  });
  const chatMessages = await prisma.chatMessage.deleteMany({
    where: { authorId: userId, NOT: { reports: { some: { status: "OPEN" } } } },
  });
  await prisma.chatMembership.deleteMany({ where: { userId } }).catch(() => {});

  // 6. Clips and the files behind them. `discardVideo` owns the
  //    knowledge of which files an asset has and re-checks ownership,
  //    so it is the only thing that should be deleting them.
  const clipRows = await prisma.videoAsset.findMany({
    where: { ownerId: userId },
    select: { id: true },
  });
  // A reported post still needs its video.
  const reportedPosts = await prisma.post.findMany({
    where: { authorId: userId, removedReason: AUTHOR_DELETED },
    select: { video: true },
  });
  const evidence = new Set(reportedPosts.map((p) => (p.video as { assetId?: string } | null)?.assetId));
  for (const v of clipRows) {
    if (evidence.has(v.id)) continue;
    await discardVideo(v.id, { id: userId, isAdmin: false }).catch(() => {});
  }

  // 7. Everything else they own outright, and every trace of who they
  //    followed, blocked, saved or supported.
  await Promise.all([
    prisma.userFollow.deleteMany({ where: { OR: [{ followerId: userId }, { followingId: userId }] } }),
    prisma.userBlock.deleteMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] } }),
    // Theirs, and "X followed you" in other people's.
    prisma.userNotification.deleteMany({ where: { OR: [{ userId }, { actionUrl: `/u/${userId}` }] } }),
    prisma.placeSave.deleteMany({ where: { userId } }),
    prisma.placeFilterSet.deleteMany({ where: { userId } }),
    prisma.articleLike.deleteMany({ where: { userId } }),
    prisma.articleSave.deleteMany({ where: { userId } }),
    prisma.campaignSupport.deleteMany({ where: { userId } }),
    prisma.eventRsvp.deleteMany({ where: { userId } }),
    prisma.clipLike.deleteMany({ where: { userId } }),
    prisma.clipSave.deleteMany({ where: { userId } }),
    prisma.themeFollow.deleteMany({ where: { userId } }),
    prisma.gratitudeHeart.deleteMany({ where: { userId } }),
    prisma.chatMessageReaction.deleteMany({ where: { userId } }),
    // A signature shows a name, a photo and a comment.
    prisma.petitionSignature.deleteMany({ where: { userId } }),
    prisma.petitionReaction.deleteMany({ where: { userId } }),
    prisma.postCommentReaction.deleteMany({ where: { userId } }),
    prisma.gratitudeCommentReaction.deleteMany({ where: { userId } }),
    prisma.articleCommentLike.deleteMany({ where: { userId } }),
    prisma.townHeroHeart.deleteMany({ where: { userId } }),
    prisma.liveComment.deleteMany({ where: { authorUserId: userId } }),
    prisma.liveStreamGrant.deleteMany({ where: { userId } }),
    // The Confession Wall. Their reports on it are detached below.
    prisma.confession.deleteMany({ where: { authorId: userId } }),
    prisma.confessionComment.deleteMany({ where: { authorId: userId } }),
    prisma.confessionSupport.deleteMany({ where: { userId } }),
    prisma.confessionCommentReaction.deleteMany({ where: { userId } }),
  ].map((p) => p.catch(() => undefined)));

  // 8. Detach, don't delete — see the header.
  await Promise.all([
    prisma.place.updateMany({
      where: { submittedByUserId: userId },
      data: { submittedByUserId: null, submitterSnapshot: null },
    }),
    prisma.event.updateMany({
      where: { hostUserId: userId },
      data: { hostUserId: null, hostNameSnapshot: FORMER_MEMBER, hostAvatarSnapshot: null },
    }),
    prisma.petition.updateMany({
      where: { creatorUserId: userId },
      data: { creatorUserId: null, creatorNameSnapshot: FORMER_MEMBER, creatorAvatarSnapshot: null },
    }),
    prisma.campaign.updateMany({
      where: { submittedByUserId: userId },
      data: { submittedByUserId: null, submitterNameSnapshot: null, submitterAvatarSnapshot: null },
    }),
    prisma.townHero.updateMany({
      where: { nominatedByUserId: userId },
      data: { nominatedByUserId: null, nominatorSnapshot: null },
    }),
    prisma.liveStream.updateMany({
      where: { ownerUserId: userId },
      data: { ownerUserId: null, ownerNameSnapshot: FORMER_MEMBER, ownerAvatarSnapshot: null },
    }),
    prisma.placeReport.updateMany({
      where: { reporterId: userId },
      data: { reporterId: null, reporterSnapshot: null },
    }),
    prisma.contentCommentReport.updateMany({ where: { reporterId: userId }, data: { reporterId: null } }),
    // Closed reports about them. An open one keeps its copy until it's closed.
    prisma.contentCommentReport.updateMany({
      where: { reportedUserId: userId, status: { not: "OPEN" } },
      data: { snapshot: null, reportedName: null, reportedUserId: null },
    }),
    prisma.postReport.updateMany({ where: { reporterId: userId }, data: { reporterId: null } }),
    prisma.chatMessageReport.updateMany({ where: { reporterId: userId }, data: { reporterId: null } }),
    prisma.confessionReport.updateMany({ where: { reporterId: userId }, data: { reporterId: null } }),
    // Reports about what they wrote on the Confession Wall: the link to
    // them goes everywhere; the words go once the report is closed (an
    // open one keeps its copy until a moderator has dealt with it).
    prisma.confessionReport.updateMany({
      where: { authorId: userId, status: { not: "OPEN" } },
      data: { authorId: null, snapshot: "" },
    }),
    prisma.confessionReport.updateMany({ where: { authorId: userId }, data: { authorId: null } }),
  ].map((p) => p.catch(() => undefined)));

  // Cavalry: their offers go, their open requests close, their photos
  // are let go (src/lib/aid-requests.ts). Before step 9, so the photos'
  // files are swept with their other uploads.
  await aidBeforeAccountDelete(userId).catch(() => undefined);
  // Education: courses they were in are recounted; students of courses
  // they taught are told (the courses go with them by cascade).
  await educationBeforeAccountDelete(userId).catch(() => undefined);

  // 9. Their avatar, cover, and anything else they uploaded that the
  //    steps above didn't already claim.
  const profile = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarUrl: true, coverUrl: true, email: true, pendingEmail: true, displayName: true },
  });
  await deleteMediaByUrls([profile?.avatarUrl, profile?.coverUrl], {
    ownerId: userId,
  }).catch(() => {});

  // 9a. Their verification documents (ID, certificates). The rows go
  //     with the User cascade below; the encrypted files are only on
  //     disk, so they go first, by hand.
  await deleteAllVerificationFiles(userId).catch(() => {});

  // 10. The row itself. Tokens, activity, likes, saves and reflections
  //     go with it by cascade.
  await prisma.user.delete({ where: { id: userId } });
  // Device push tokens have no FK to User, so no cascade — remove them by hand.
  await removeAllPushTokens(userId);

  // 10a. Their email address, where it was written down about them: the
  //      log of emails sent, and "X joined" in every admin's bell.
  const emails = [profile?.email, profile?.pendingEmail].filter((e): e is string => !!e);
  await Promise.all(
    [
      prisma.emailLog.deleteMany({ where: { toEmail: { in: emails } } }),
      prisma.adminNotification.deleteMany({
        where: { OR: [{ actionUrl: { contains: userId } }, { message: { in: emails } }] },
      }),
    ].map((q) => q.catch(() => undefined)),
  );

  if (profile) await forgetInNotifications(profile.displayName).catch(() => undefined);

  // 10b. Every other file they uploaded (photos sent in chats and
  //      messages, mostly), unless something that stays still shows it:
  //      a place's photo, a reported post.
  await deleteUnusedFilesOf(userId).catch(() => undefined);

  // 11. Every child row is gone now, cascades included. Put the
  //     counters back. Best-effort on purpose: the account IS deleted
  //     by this point, and a failure here must not turn a completed
  //     deletion into an error the person is told to retry.
  await recountCounters({ scopeIds: counterScope }).catch(() => undefined);

  return {
    posts: posts.length,
    comments: comments.count,
    gratitude: gratitude.count,
    messages: messages.count,
    chatMessages: chatMessages.count,
  };
}

/** Re-exported so callers don't reach past this module for it. */
export { postImageUrls };
