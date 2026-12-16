/**
 * Privacy controls a member sets in Settings → Privacy:
 *
 *  • Private profile (User.privateProfile). People who aren't mutual
 *    followers (each follows the other) see only the name, the photo and
 *    a "This profile is private" notice: no posts, streaks, badges,
 *    follower lists or details. What they post by name in rooms and the
 *    feed stays where it was posted; anonymous content is unaffected.
 *  • Who can message me (User.messagePolicy). Checked only when a NEW
 *    conversation would start; conversations that already exist carry on.
 *
 * `canSeeProfile` is the one gate: every profile route and page asks it,
 * so a new one can't forget half of the rule.
 */
import type { MessagePolicy } from "@prisma/client";
import { prisma } from "./db";

export const MESSAGE_POLICIES: readonly MessagePolicy[] = ["EVERYONE", "FOLLOWING", "NOBODY"];

export function isMessagePolicy(x: unknown): x is MessagePolicy {
  return typeof x === "string" && (MESSAGE_POLICIES as readonly string[]).includes(x);
}

export interface PrivacySettings {
  privateProfile: boolean;
  messagePolicy: MessagePolicy;
}

export async function getPrivacySettings(userId: string): Promise<PrivacySettings | null> {
  return prisma.user.findUnique({ where: { id: userId }, select: { privateProfile: true, messagePolicy: true } });
}

export async function savePrivacySettings(userId: string, patch: Partial<PrivacySettings>): Promise<PrivacySettings> {
  return prisma.user.update({
    where: { id: userId },
    data: {
      ...(typeof patch.privateProfile === "boolean" ? { privateProfile: patch.privateProfile } : {}),
      ...(patch.messagePolicy && isMessagePolicy(patch.messagePolicy) ? { messagePolicy: patch.messagePolicy } : {}),
    },
    select: { privateProfile: true, messagePolicy: true },
  });
}

/** Each follows the other. */
export async function areMutualFollowers(a: string, b: string): Promise<boolean> {
  if (!a || !b || a === b) return false;
  const n = await prisma.userFollow.count({
    where: { OR: [{ followerId: a, followingId: b }, { followerId: b, followingId: a }] },
  });
  return n === 2;
}

/**
 * May this viewer see the owner's profile in full (posts, streaks, badges,
 * follower lists, bio and details)? Always true for the owner and for a
 * public profile; for a private one, only for mutual followers.
 * Blocking and banned accounts are checked by the profile lib, not here.
 */
export async function canSeeProfile(viewerId: string | null | undefined, ownerId: string): Promise<boolean> {
  if (viewerId && viewerId === ownerId) return true;
  const owner = await prisma.user.findUnique({ where: { id: ownerId }, select: { privateProfile: true } });
  if (!owner || !owner.privateProfile) return true;
  if (!viewerId) return false;
  return areMutualFollowers(viewerId, ownerId);
}

export const MESSAGE_REFUSED = {
  NOBODY: "This member isn't accepting new messages.",
  FOLLOWING: "This member only accepts new messages from people they follow.",
} as const;

/**
 * Why the sender may not START a conversation with the recipient, or null
 * when they may. Only for a new conversation: one that exists carries on.
 */
export async function newConversationRefusal(senderId: string, recipientId: string): Promise<string | null> {
  const r = await prisma.user.findUnique({ where: { id: recipientId }, select: { messagePolicy: true } });
  if (!r || r.messagePolicy === "EVERYONE") return null;
  if (r.messagePolicy === "NOBODY") return MESSAGE_REFUSED.NOBODY;
  const follows = await prisma.userFollow.count({ where: { followerId: recipientId, followingId: senderId } });
  return follows ? null : MESSAGE_REFUSED.FOLLOWING;
}

/** Throws a plain Error with the sentence for the sender (lib/dm's sendMessage). */
export async function assertMayStartConversation(senderId: string, recipientId: string): Promise<void> {
  const refusal = await newConversationRefusal(senderId, recipientId);
  if (refusal) throw new Error(refusal);
}

/**
 * Whether a Message button would work for this viewer: a conversation
 * already exists, or the recipient's setting lets them start one.
 */
export async function canMessage(viewerId: string, otherId: string): Promise<boolean> {
  if (!viewerId || viewerId === otherId) return false;
  const [userAId, userBId] = viewerId < otherId ? [viewerId, otherId] : [otherId, viewerId];
  const existing = await prisma.conversation.findUnique({ where: { userAId_userBId: { userAId, userBId } }, select: { id: true } });
  if (existing) return true;
  return (await newConversationRefusal(viewerId, otherId)) === null;
}

/**
 * What someone who may not see a private profile gets: the name and the
 * photo. Everything else is emptied, so a client that ignores `isPrivate`
 * still shows nothing it shouldn't.
 */
export function privateProfileView<P extends {
  bio: string | null;
  location: string | null;
  coverUrl: string | null;
  postCount: number;
  roomCount: number;
  followerCount: number;
  followingCount: number;
}>(profile: P): P {
  return { ...profile, bio: null, location: null, coverUrl: null, postCount: 0, roomCount: 0, followerCount: 0, followingCount: 0 };
}
