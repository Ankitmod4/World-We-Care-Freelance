/**
 * "Download my data": everything the site holds about one member, as JSON.
 *
 * The right of access (GDPR art. 15) and portability (art. 20). It covers
 * what they wrote, what they did (likes, saves, RSVPs, signatures…), their
 * settings, sign-in history and money. It leaves out:
 *   - secrets: password hash, sign-in tokens, push tokens, saved payout
 *     details (stored encrypted; the hint is included);
 *   - other people's words: direct messages are the member's own sent
 *     ones only, and donations received hide anonymous donors' names and
 *     every donor's email;
 *   - staff internals: who reviewed something and their private notes.
 *     The outcome (approved, rejected and the reason given) is included.
 *
 * Each list is capped (ROW_CAP). Reaching it is noted in `truncated`, so a
 * member with an enormous history is told rather than silently cut short.
 */
import { prisma } from "./db";
import { verificationsForExport } from "./verifications";
import { aidForExport } from "./aid-requests";
import { educationForExport } from "./courses";
import { supportForExport } from "./support";

const ROW_CAP = 20_000;
const asc = { createdAt: "asc" } as const;

/** Adds each member's current display name (null if they have since deleted their account). */
async function withNames<T extends { memberId: string }>(rows: T[]) {
  const people = await prisma.user.findMany({ where: { id: { in: rows.map((r) => r.memberId) } }, select: { id: true, displayName: true } });
  const name = new Map(people.map((p) => [p.id, p.displayName]));
  return rows.map((r) => ({ ...r, name: name.get(r.memberId) ?? null }));
}

export async function buildDataExport(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      pendingEmail: true,
      displayName: true,
      bio: true,
      location: true,
      avatarUrl: true,
      coverUrl: true,
      countryId: true,
      anonymousByDefault: true,
      isActive: true,
      bannedAt: true,
      banReason: true,
      emailVerifiedAt: true,
      lastLoginAt: true,
      termsAcceptedAt: true,
      colorThemeId: true,
      appearanceMode: true,
      brandTone: true,
      digestEnabled: true,
      digestHour: true,
      timezone: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  if (!user) return null;

  const take = ROW_CAP;
  const where = { userId };
  const lists = {
    // ── What they wrote ──
    posts: prisma.post.findMany({ where: { authorId: userId }, orderBy: asc, take }),
    postComments: prisma.postComment.findMany({ where: { authorId: userId }, orderBy: asc, take }),
    confessions: prisma.confession.findMany({ where: { authorId: userId }, orderBy: asc, take }),
    confessionComments: prisma.confessionComment.findMany({ where: { authorId: userId }, orderBy: asc, take }),
    gratitudeEntries: prisma.gratitudeEntry.findMany({ where: { authorId: userId }, orderBy: asc, take }),
    gratitudeComments: prisma.gratitudeComment.findMany({ where: { authorId: userId }, orderBy: asc, take }),
    articleComments: prisma.articleComment.findMany({ where: { authorId: userId }, orderBy: asc, take }),
    clipComments: prisma.clipComment.findMany({ where: { authorId: userId }, orderBy: asc, take }),
    liveComments: prisma.liveComment.findMany({ where: { authorUserId: userId }, orderBy: asc, take }),
    chatMessages: prisma.chatMessage.findMany({ where: { authorId: userId }, orderBy: asc, take }),
    directMessagesSent: prisma.directMessage.findMany({
      where: { senderId: userId },
      select: { id: true, conversationId: true, body: true, imageUrl: true, deletedAt: true, createdAt: true },
      orderBy: asc,
      take,
    }),
    journal: prisma.dailyReflection.findMany({ where, orderBy: asc, take }),
    eventsHosted: prisma.event.findMany({
      where: { hostUserId: userId },
      omit: { reviewedBy: true, createdByAdminId: true },
      orderBy: asc,
      take,
    }),
    campaignsSubmitted: prisma.campaign.findMany({
      where: { submittedByUserId: userId },
      omit: { reviewedByAdminId: true, createdByAdminId: true },
      orderBy: asc,
      take,
    }),
    petitionsStarted: prisma.petition.findMany({
      where: { creatorUserId: userId },
      omit: { reviewedBy: true, createdByAdminId: true },
      orderBy: asc,
      take,
    }),
    placesSubmitted: prisma.place.findMany({ where: { submittedByUserId: userId }, omit: { reviewedByAdminId: true }, orderBy: asc, take }),
    townHeroesNominated: prisma.townHero.findMany({ where: { nominatedByUserId: userId }, omit: { reviewedByAdminId: true }, orderBy: asc, take }),
    liveStreams: prisma.liveStream.findMany({ where: { ownerUserId: userId }, orderBy: asc, take }),
    uploads: prisma.uploadedFile.findMany({ where: { ownerId: userId, ownerKind: "USER" }, select: { url: true, category: true, bytes: true, mime: true, createdAt: true }, orderBy: asc, take }),

    // ── What they did ──
    postLikes: prisma.postLike.findMany({ where, take }),
    postReactions: prisma.postCommentReaction.findMany({ where, take }),
    savedPosts: prisma.postSave.findMany({ where, take }),
    savedArticles: prisma.articleSave.findMany({ where, take }),
    savedClips: prisma.clipSave.findMany({ where, take }),
    savedPlaces: prisma.placeSave.findMany({ where, take }),
    articleLikes: prisma.articleLike.findMany({ where, take }),
    articleCommentLikes: prisma.articleCommentLike.findMany({ where, take }),
    clipLikes: prisma.clipLike.findMany({ where, take }),
    clipCommentLikes: prisma.clipCommentLike.findMany({ where, take }),
    confessionSupports: prisma.confessionSupport.findMany({ where, take }),
    confessionCommentReactions: prisma.confessionCommentReaction.findMany({ where, take }),
    // Reports they filed on the Confession Wall. Never the author field:
    // that is someone else's identity.
    confessionReportsFiled: prisma.confessionReport.findMany({
      where: { reporterId: userId },
      select: { id: true, targetType: true, targetId: true, reason: true, notes: true, status: true, createdAt: true },
      take,
    }),
    gratitudeHearts: prisma.gratitudeHeart.findMany({ where, take }),
    gratitudeCommentReactions: prisma.gratitudeCommentReaction.findMany({ where, take }),
    chatMessageReactions: prisma.chatMessageReaction.findMany({ where, take }),
    petitionReactions: prisma.petitionReaction.findMany({ where, take }),
    townHeroHearts: prisma.townHeroHeart.findMany({ where, take }),
    eventRsvps: prisma.eventRsvp.findMany({ where, take }),
    petitionSignatures: prisma.petitionSignature.findMany({ where, take }),
    campaignSupports: prisma.campaignSupport.findMany({ where, take }),
    chatRooms: prisma.chatMembership.findMany({ where, take }),
    themesFollowed: prisma.themeFollow.findMany({ where, take }),
    savedPlaceFilters: prisma.placeFilterSet.findMany({ where, take }),
    following: prisma.userFollow
      .findMany({ where: { followerId: userId }, select: { followingId: true, createdAt: true }, take })
      .then((rows) => withNames(rows.map((r) => ({ memberId: r.followingId, since: r.createdAt })))),
    followers: prisma.userFollow
      .findMany({ where: { followingId: userId }, select: { followerId: true, createdAt: true }, take })
      .then((rows) => withNames(rows.map((r) => ({ memberId: r.followerId, since: r.createdAt })))),
    blocked: prisma.userBlock
      .findMany({ where: { blockerId: userId }, select: { blockedId: true, createdAt: true }, take })
      .then((rows) => withNames(rows.map((r) => ({ memberId: r.blockedId, since: r.createdAt })))),
    reportsFiled: Promise.all([
      prisma.postReport.findMany({ where: { reporterId: userId }, select: { id: true, targetType: true, postId: true, commentId: true, reason: true, notes: true, status: true, resolution: true, createdAt: true }, take }),
      prisma.contentCommentReport.findMany({ where: { reporterId: userId }, select: { id: true, kind: true, commentId: true, reason: true, notes: true, status: true, resolution: true, createdAt: true }, take }),
      prisma.chatMessageReport.findMany({ where: { reporterId: userId }, select: { id: true, messageId: true, roomId: true, reason: true, notes: true, status: true, createdAt: true }, take }),
      prisma.placeReport.findMany({ where: { reporterId: userId }, select: { id: true, placeId: true, kind: true, notes: true, status: true, resolution: true, createdAt: true }, take }),
    ]).then(([posts, comments, chat, places]) => ({ posts, comments, chat, places })),

    // ── Account ──
    notifications: prisma.userNotification.findMany({ where, orderBy: asc, take }),
    signInAndAccountHistory: prisma.userActivity.findMany({ where, orderBy: asc, take }),
    streaks: prisma.userStreak.findMany({ where, take }),
    badges: prisma.userBadge.findMany({ where, take }),
    devices: prisma.devicePushToken.findMany({ where, select: { platform: true, createdAt: true, lastSeenAt: true }, take }),

    // ── Money ──
    donationsGiven: prisma.donation.findMany({
      where: { donorUserId: userId },
      select: {
        id: true, grossCents: true, currency: true, isAnonymous: true, message: true, recipientNameSnapshot: true,
        campaignId: true, eventId: true, causeTitleSnapshot: true, status: true, refundedCents: true,
        succeededAt: true, refundedAt: true, createdAt: true,
      },
      orderBy: asc,
      take,
    }),
    donationsReceived: prisma.donation
      .findMany({
        where: { recipientUserId: userId },
        select: {
          id: true, grossCents: true, platformFeeCents: true, stripeFeeCents: true, netCents: true, refundedCents: true,
          currency: true, isAnonymous: true, donorNameSnapshot: true, message: true, causeTitleSnapshot: true,
          status: true, availableAt: true, succeededAt: true, refundedAt: true, createdAt: true,
        },
        orderBy: asc,
        take,
      })
      .then((rows) => rows.map(({ donorNameSnapshot, ...d }) => ({ ...d, donorName: d.isAnonymous ? null : donorNameSnapshot }))),
    verifications: verificationsForExport(userId),
    // Cavalry help requests and incidents they posted, offers, updates, reports filed.
    cavalry: aidForExport(userId),
    // Teacher profile, courses taught (with classes), enrolments.
    education: educationForExport(userId),
    // Support requests and their replies (not staff notes).
    supportTickets: supportForExport(userId),
    payoutMethods: prisma.payoutMethod.findMany({ where, select: { id: true, type: true, label: true, displayHint: true, isDefault: true, createdAt: true } }),
    payouts: prisma.payout.findMany({
      where,
      select: { id: true, amountCents: true, feeCents: true, netCents: true, currency: true, status: true, rejectionReason: true, requestedAt: true, reviewedAt: true, paidAt: true, createdAt: true },
      orderBy: asc,
      take,
    }),
  };

  const keys = Object.keys(lists) as (keyof typeof lists)[];
  const values = await Promise.all(keys.map((k) => lists[k]));
  const data = Object.fromEntries(keys.map((k, i) => [k, values[i]])) as { [K in keyof typeof lists]: Awaited<(typeof lists)[K]> };

  const truncated = keys.filter((k) => Array.isArray(data[k]) && (data[k] as unknown[]).length >= ROW_CAP);
  const country = user.countryId ? await prisma.country.findUnique({ where: { id: user.countryId }, select: { name: true } }) : null;

  return {
    exportedAt: new Date().toISOString(),
    about:
      "Everything WorldWeCare holds about your account. Direct messages include only the ones you sent. Times are UTC. Amounts are in cents.",
    ...(truncated.length ? { truncated: { lists: truncated, note: `These lists stop at ${ROW_CAP} items. Contact us for the rest.` } } : {}),
    account: { ...user, country: country?.name ?? null },
    ...data,
  };
}
