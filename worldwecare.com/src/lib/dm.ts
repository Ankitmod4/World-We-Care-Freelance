/**
 * Direct messages — 1:1 threads with a request/pending inbox, seen
 * receipts, unread counts and typing. Pair is stored sorted so a
 * conversation is unique per pair. Blocking (either direction) hides
 * and forbids messaging; bodies are banned-word masked at read time.
 * DMs are always identified (never anonymous).
 */
import { prisma } from "./db";
import { getMasker } from "./banned-words";
import { sendPushToUsers } from "./push";
import { wantedBy } from "./notification-prefs";
import { isFollowing } from "./follows";
import { encodeCursor as encodeChatCursor, newerThan, type Cursor } from "./cursor";
import { tooFast } from "./spam-guard";
import { isOwnUpload } from "./local-path";
import { getUploadBase } from "./settings";
import { assertMayStartConversation } from "./privacy";

const BODY_MAX = 4000;

function pair(a: string, b: string): { userAId: string; userBId: string } {
  return a < b ? { userAId: a, userBId: b } : { userAId: b, userBId: a };
}

async function areBlocked(a: string, b: string): Promise<boolean> {
  const row = await prisma.userBlock.findFirst({
    where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] },
    select: { id: true },
  });
  return !!row;
}

async function userMini(ids: string[]) {
  if (!ids.length) return new Map<string, { id: string; displayName: string; avatarUrl: string | null }>();
  const rows = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, displayName: true, avatarUrl: true },
  });
  return new Map(rows.map((u) => [u.id, u]));
}

export interface ConversationSummary {
  id: string;
  otherId: string;
  otherName: string;
  otherAvatar: string | null;
  lastMessageText: string | null;
  lastMessageAt: string;
  lastSenderId: string | null;
  unread: number;
  isAccepted: boolean;
  /** No push and no new-message pop-up for this thread; it still counts as unread. */
  muted: boolean;
  /** In the viewer's Archived list (an accepted thread they put away). */
  archived: boolean;
}

/**
 * Which box: the inbox ("primary"), pending "requests", or the threads
 * the viewer "archived".
 *
 * `archivedAt` means two things, told apart by `isAccepted`: on a
 * pending request it is "declined" (see declineRequest) and that thread
 * never shows anywhere; on an accepted thread it is "archived" and the
 * thread lives in the Archived list.
 */
export type ConversationBox = "primary" | "requests" | "archived";

/** True when this side "deleted" the conversation and nothing has arrived since. */
function clearedAway(p: { clearedAt: Date | null }, lastMessageAt: Date): boolean {
  return !!p.clearedAt && lastMessageAt <= p.clearedAt;
}

/** Inbox ("primary"), the pending "requests" box, or "archived" for a viewer. */
export async function listConversations(
  viewerId: string,
  box: ConversationBox,
): Promise<ConversationSummary[]> {
  const parts = await prisma.conversationParticipant.findMany({
    where:
      box === "archived"
        ? { userId: viewerId, isAccepted: true, archivedAt: { not: null } }
        : { userId: viewerId, isAccepted: box === "primary", archivedAt: null },
    include: { conversation: true },
    orderBy: { conversation: { lastMessageAt: "desc" } },
    take: 100,
  });
  return summarize(viewerId, parts);
}

type PartWithConvo = Awaited<
  ReturnType<typeof prisma.conversationParticipant.findMany<{ include: { conversation: true } }>>
>[number];

/** Participant rows -> inbox rows. Blocked and "deleted for me" threads drop out. */
async function summarize(viewerId: string, parts: PartWithConvo[]): Promise<ConversationSummary[]> {
  const otherIds = parts.map((p) => (p.conversation.userAId === viewerId ? p.conversation.userBId : p.conversation.userAId));
  const [users, mask, blockedIds] = await Promise.all([
    userMini(otherIds),
    getMasker(),
    getBlockedSet(viewerId),
  ]);

  const out: ConversationSummary[] = [];
  for (const p of parts) {
    const c = p.conversation;
    const otherId = c.userAId === viewerId ? c.userBId : c.userAId;
    if (blockedIds.has(otherId)) continue; // hide blocked threads
    // Deleted for me, and nothing new since: gone from my lists until a
    // new message arrives (lastMessageAt then moves past clearedAt).
    if (clearedAway(p, c.lastMessageAt)) continue;
    const unread = await prisma.directMessage.count({
      where: {
        conversationId: c.id,
        senderId: { not: viewerId },
        deletedAt: null,
        ...(p.lastReadAt ? { createdAt: { gt: p.lastReadAt } } : {}),
      },
    });
    const u = users.get(otherId);
    out.push({
      id: c.id,
      otherId,
      otherName: u?.displayName ?? "Member",
      otherAvatar: u?.avatarUrl ?? null,
      lastMessageText: c.lastMessageText ? mask(c.lastMessageText) : null,
      lastMessageAt: c.lastMessageAt.toISOString(),
      lastSenderId: c.lastSenderId,
      unread,
      isAccepted: p.isAccepted,
      muted: !!p.mutedAt,
      archived: p.isAccepted && !!p.archivedAt,
    });
  }
  return out;
}

async function getBlockedSet(viewerId: string): Promise<Set<string>> {
  const rows = await prisma.userBlock.findMany({
    where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
    select: { blockerId: true, blockedId: true },
  });
  const set = new Set<string>();
  for (const r of rows) set.add(r.blockerId === viewerId ? r.blockedId : r.blockerId);
  return set;
}

export interface DmMessage {
  id: string;
  senderId: string;
  body: string;
  imageUrl: string | null;
  deleted: boolean;
  isOwn: boolean;
  createdAt: string;
}

/** A typing signal counts for this long (the stream and the thread GET agree). */
const TYPING_FRESH_MS = 6000;

export interface ThreadView {
  conversationId: string | null;
  other: { id: string; name: string; avatar: string | null } | null;
  isAccepted: boolean;      // viewer's own accepted state
  isRequest: boolean;       // this thread is a pending request FOR the viewer
  blocked: boolean;
  otherLastReadAt: string | null;
  /** The other person signalled typing in the last 6 s (same rule as the stream's `typing` event) — for polling clients. */
  otherTyping: boolean;
  /** The viewer muted this thread (no push or pop-up for it). */
  muted: boolean;
  /** The viewer archived this thread. */
  archived: boolean;
  messages: DmMessage[];
  nextCursor: string | null;
}

/** Thread with a specific user. Returns a virtual empty thread when no
 *  conversation exists yet (so the composer can start one). */
export async function getThread(
  viewerId: string,
  otherId: string,
  cursor?: string | null,
  limit = 30,
): Promise<ThreadView | null> {
  if (otherId === viewerId) return null;
  const other = (await userMini([otherId])).get(otherId);
  if (!other) return null;
  const blocked = await areBlocked(viewerId, otherId);

  const { userAId, userBId } = pair(viewerId, otherId);
  const convo = await prisma.conversation.findUnique({
    where: { userAId_userBId: { userAId, userBId } },
    include: { participants: true },
  });

  if (!convo) {
    return {
      conversationId: null,
      other: { id: other.id, name: other.displayName, avatar: other.avatarUrl },
      isAccepted: true,
      isRequest: false,
      blocked,
      otherLastReadAt: null,
      otherTyping: false,
      muted: false,
      archived: false,
      messages: [],
      nextCursor: null,
    };
  }

  const mine = convo.participants.find((p) => p.userId === viewerId);
  const theirs = convo.participants.find((p) => p.userId === otherId);

  const take = Math.min(50, Math.max(10, limit));
  const cur = cursor ? decodeCursor(cursor) : null;
  const rows = await prisma.directMessage.findMany({
    where: {
      conversationId: convo.id,
      // "Delete conversation" hides everything up to that moment, for the viewer only.
      ...(mine?.clearedAt ? { createdAt: { gt: mine.clearedAt } } : {}),
      ...(cur ? { OR: [{ createdAt: { lt: cur.createdAt } }, { createdAt: cur.createdAt, id: { lt: cur.id } }] } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: take + 1,
  });
  const hasMore = rows.length > take;
  const slice = (hasMore ? rows.slice(0, take) : rows).reverse(); // chronological
  const mask = await getMasker();

  const messages: DmMessage[] = slice.map((m) => ({
    id: m.id,
    senderId: m.senderId,
    body: m.deletedAt ? "" : mask(m.body),
    imageUrl: m.deletedAt ? null : m.imageUrl,
    deleted: !!m.deletedAt,
    isOwn: m.senderId === viewerId,
    createdAt: m.createdAt.toISOString(),
  }));

  const oldest = hasMore ? slice[0] : null;

  return {
    conversationId: convo.id,
    other: { id: other.id, name: other.displayName, avatar: other.avatarUrl },
    isAccepted: mine?.isAccepted ?? true,
    isRequest: mine ? !mine.isAccepted : false,
    blocked,
    otherLastReadAt: theirs?.lastReadAt?.toISOString() ?? null,
    otherTyping: !blocked && !!theirs?.typingAt && Date.now() - theirs.typingAt.getTime() < TYPING_FRESH_MS,
    muted: !!mine?.mutedAt,
    archived: !!mine?.isAccepted && !!mine?.archivedAt,
    messages,
    nextCursor: oldest ? encodeCursor({ createdAt: oldest.createdAt, id: oldest.id }) : null,
  };
}

export async function sendMessage(
  viewerId: string,
  otherId: string,
  input: { body: string; imageUrl?: string | null },
): Promise<{ conversationId: string; message: DmMessage }> {
  if (otherId === viewerId) throw new Error("You can't message yourself.");
  const body = (input.body ?? "").trim();
  const imageUrl = input.imageUrl?.trim() || null;
  if (imageUrl && !isOwnUpload(imageUrl, await getUploadBase())) throw new Error("Send a picture you upload here.");
  if (!body && !imageUrl) throw new Error("Write a message first.");
  if (body.length > BODY_MAX) throw new Error("Message is too long.");
  if (await areBlocked(viewerId, otherId)) throw new Error("You can't message this member.");

  // The recipient must be a real, active, unbanned member, on every
  // send and not only the first. Checking only when the conversation was
  // created let messages keep piling up in a thread with someone who had
  // since been banned or had deactivated, where nobody would read them.
  const recipient = await prisma.user.findUnique({ where: { id: otherId }, select: { isActive: true, bannedAt: true } });
  if (!recipient || !recipient.isActive || recipient.bannedAt) throw new Error("This member isn't available.");

  const { userAId, userBId } = pair(viewerId, otherId);
  let convo = await prisma.conversation.findUnique({
    where: { userAId_userBId: { userAId, userBId } },
    include: { participants: true },
  });

  if (!convo) {
    // Privacy (lib/privacy): the recipient's "Who can message me". Only a
    // new conversation is checked; one that exists carries on.
    await assertMayStartConversation(viewerId, otherId);
    if (tooFast(viewerId, "newConversation")) {
      throw new Error("You've started a lot of new chats. Try again in a while.");
    }
    // First-ever message: recipient's thread is a request unless they
    // already follow the sender.
    const recipientFollowsSender = await isFollowing(otherId, viewerId);
    convo = await prisma.conversation.create({
      data: {
        userAId,
        userBId,
        lastMessageAt: new Date(),
        participants: {
          create: [
            { userId: viewerId, isAccepted: true },
            { userId: otherId, isAccepted: recipientFollowsSender },
          ],
        },
      },
      include: { participants: true },
    });
  } else {
    // Sending implies the sender has accepted their side, even one they
    // declined before.
    const mine = convo.participants.find((p) => p.userId === viewerId);
    if (mine && (!mine.isAccepted || mine.archivedAt)) {
      await prisma.conversationParticipant.update({
        where: { id: mine.id },
        data: { isAccepted: true, archivedAt: null },
      });
    }
  }

  const message = await prisma.directMessage.create({
    data: { conversationId: convo.id, senderId: viewerId, body, imageUrl },
  });

  const preview = body || "📷 Photo";
  await prisma.$transaction([
    prisma.conversation.update({
      where: { id: convo.id },
      data: { lastMessageAt: message.createdAt, lastMessageText: preview.slice(0, 300), lastSenderId: viewerId },
    }),
    // Sender has "read" their own message; clear their typing flag.
    prisma.conversationParticipant.updateMany({
      where: { conversationId: convo.id, userId: viewerId },
      data: { lastReadAt: message.createdAt, typingAt: null },
    }),
  ]);

  // No bell notification for DMs — the unread count on the header
  // Messages icon is the single source of truth. Phones get one push,
  // for the first message they haven't read, without the words in it.
  // A new message brings an archived chat back to the inbox, unless it
  // is muted too (muted + archived is "put away and keep quiet"). A
  // declined request (not accepted + archivedAt) stays where it is.
  await prisma.conversationParticipant.updateMany({
    where: { conversationId: convo.id, userId: { not: viewerId }, isAccepted: true, archivedAt: { not: null }, mutedAt: null },
    data: { archivedAt: null },
  });
  const theirs = await prisma.conversationParticipant.findFirst({
    where: { conversationId: convo.id, userId: { not: viewerId }, archivedAt: null },
  });
  // Muted: still unread for them, but no push.
  if (theirs && !theirs.mutedAt) {
    const unread = await prisma.directMessage.count({
      where: {
        conversationId: convo.id,
        senderId: viewerId,
        deletedAt: null,
        ...(theirs.lastReadAt ? { createdAt: { gt: theirs.lastReadAt } } : {}),
      },
    });
    if (unread === 1) {
      const me = await prisma.user.findUnique({ where: { id: viewerId }, select: { displayName: true } });
      const name = (await getMasker())(me?.displayName ?? "Someone");
      // Respect a muted "messages" group (src/lib/notification-prefs.ts).
      void wantedBy([theirs.userId], "DIRECT_MESSAGE", "push").then((ids) =>
        sendPushToUsers(ids, {
          title: theirs.isAccepted ? "New message" : "New message request",
          body: theirs.isAccepted ? `${name} sent you a message.` : `${name} would like to message you.`,
          data: { url: `/messages/${viewerId}` },
        }),
      );
    }
  }

  const mask = await getMasker();

  return {
    conversationId: convo.id,
    message: {
      id: message.id,
      senderId: viewerId,
      body: mask(message.body),
      imageUrl: message.imageUrl,
      deleted: false,
      isOwn: true,
      createdAt: message.createdAt.toISOString(),
    },
  };
}

export async function markRead(viewerId: string, conversationId: string): Promise<void> {
  await prisma.conversationParticipant.updateMany({
    where: { conversationId, userId: viewerId },
    data: { lastReadAt: new Date() },
  });
}

export async function acceptRequest(viewerId: string, conversationId: string): Promise<void> {
  await prisma.conversationParticipant.updateMany({
    where: { conversationId, userId: viewerId },
    data: { isAccepted: true, archivedAt: null },
  });
}

/**
 * Decline a request: it leaves the viewer's lists and later messages
 * from that person stay out of them too. Nothing is deleted.
 *
 * It used to delete the whole thread for both people. That let someone
 * send abuse and then remove every trace of it by declining their own
 * side, and let a sender start again with a clean new request.
 */
export async function declineRequest(viewerId: string, conversationId: string): Promise<void> {
  const res = await prisma.conversationParticipant.updateMany({
    where: { conversationId, userId: viewerId, isAccepted: false },
    data: { archivedAt: new Date(), typingAt: null },
  });
  if (res.count === 0) throw new Error("There's no request to decline.");
}

export async function deleteMessage(viewerId: string, messageId: string): Promise<void> {
  const m = await prisma.directMessage.findUnique({ where: { id: messageId }, select: { senderId: true } });
  if (!m) return;
  if (m.senderId !== viewerId) throw new Error("You can only delete your own messages.");
  await removeMessage(messageId);
}

/** Hide one message, and stop quoting it in the two inboxes. */
export async function removeMessage(id: string): Promise<boolean> {
  const gone = await prisma.directMessage.updateMany({ where: { id, deletedAt: null }, data: { deletedAt: new Date() } });
  if (!gone.count) return false;
  const m = await prisma.directMessage.findUniqueOrThrow({ where: { id }, select: { conversationId: true } });
  await refreshPreview(m.conversationId);
  return true;
}

/** Point the inbox preview at the last message still there. False if none is. */
export async function refreshPreview(conversationId: string): Promise<boolean> {
  const last = await prisma.directMessage.findFirst({
    where: { conversationId, deletedAt: null },
    orderBy: { createdAt: "desc" },
  });
  await prisma.conversation.update({
    where: { id: conversationId },
    data: last
      ? { lastMessageText: last.body.slice(0, 300) || "📷 Photo", lastMessageAt: last.createdAt, lastSenderId: last.senderId }
      : { lastMessageText: null },
  });
  return !!last;
}

export async function setTyping(viewerId: string, conversationId: string): Promise<void> {
  await prisma.conversationParticipant.updateMany({
    where: { conversationId, userId: viewerId },
    data: { typingAt: new Date() },
  });
}

/** True when the conversation exists and the viewer is one of its two people. */
export async function isParticipant(viewerId: string, conversationId: string): Promise<boolean> {
  const row = await prisma.conversationParticipant.findFirst({
    where: { conversationId, userId: viewerId },
    select: { id: true },
  });
  return !!row;
}

/**
 * For the SSE stream: messages after the `(createdAt, id)` cursor, ids
 * deleted since `deletedSince`, and the other side's read + typing
 * state. Null when the conversation doesn't exist or the viewer
 * isn't in it.
 */
export async function pollThread(
  viewerId: string,
  conversationId: string,
  after: Cursor,
  deletedSince: Date,
): Promise<{
  messages: DmMessage[];
  /** Resume point for the next poll: "<iso>|<id>". */
  cursor: string | null;
  deletedIds: string[];
  /** Newest deletedAt seen — pass back as the next `deletedSince`. */
  deletedUpTo: Date;
  otherLastReadAt: string | null;
  otherTyping: boolean;
} | null> {
  const convo = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: { participants: true },
  });
  if (!convo) return null;
  if (!convo.participants.some((p) => p.userId === viewerId)) return null;
  const theirs = convo.participants.find((p) => p.userId !== viewerId);
  const mine = convo.participants.find((p) => p.userId === viewerId);

  const [rows, deleted] = await Promise.all([
    prisma.directMessage.findMany({
      where: {
        AND: [
          { conversationId },
          newerThan(after),
          // A client with an empty (just-deleted) thread asks from the epoch.
          ...(mine?.clearedAt ? [{ createdAt: { gt: mine.clearedAt } }] : []),
        ],
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: 50,
    }),
    // Soft deletes after delivery — DMs can't be edited, so this is the
    // only change an already-delivered message can go through.
    prisma.directMessage.findMany({
      where: { conversationId, deletedAt: { gt: deletedSince } },
      orderBy: { deletedAt: "asc" },
      take: 200,
      select: { id: true, deletedAt: true },
    }),
  ]);
  const mask = await getMasker();
  const messages: DmMessage[] = rows.map((m) => ({
    id: m.id,
    senderId: m.senderId,
    body: m.deletedAt ? "" : mask(m.body),
    imageUrl: m.deletedAt ? null : m.imageUrl,
    deleted: !!m.deletedAt,
    isOwn: m.senderId === viewerId,
    createdAt: m.createdAt.toISOString(),
  }));
  const typingFresh = theirs?.typingAt ? Date.now() - theirs.typingAt.getTime() < TYPING_FRESH_MS : false;
  const newest = rows[rows.length - 1];
  const lastDeleted = deleted[deleted.length - 1]?.deletedAt;
  // A message deleted before it was ever delivered already arrives with
  // deleted: true in `messages`; don't announce it twice.
  const delivered = new Set(rows.map((r) => r.id));
  return {
    messages,
    cursor: newest ? encodeChatCursor(newest.createdAt, newest.id) : null,
    deletedIds: deleted.filter((d) => !delivered.has(d.id)).map((d) => d.id),
    deletedUpTo: lastDeleted ?? deletedSince,
    otherLastReadAt: theirs?.lastReadAt?.toISOString() ?? null,
    otherTyping: typingFresh,
  };
}

export async function unreadTotals(viewerId: string): Promise<{ inbox: number; requests: number }> {
  const [parts, blockedIds] = await Promise.all([
    prisma.conversationParticipant.findMany({
      where: { userId: viewerId, archivedAt: null },
      include: { conversation: { select: { id: true, userAId: true, userBId: true } } },
    }),
    getBlockedSet(viewerId),
  ]);
  let inbox = 0;
  let requests = 0;
  for (const p of parts) {
    // Same rule as listConversations: a blocked thread is hidden, so it
    // must not count either, or the badge shows an unread you can't open.
    const otherId = p.conversation.userAId === viewerId ? p.conversation.userBId : p.conversation.userAId;
    if (blockedIds.has(otherId)) continue;
    const cnt = await prisma.directMessage.count({
      where: {
        conversationId: p.conversationId,
        senderId: { not: viewerId },
        deletedAt: null,
        ...(p.lastReadAt ? { createdAt: { gt: p.lastReadAt } } : {}),
      },
    });
    if (cnt > 0) {
      if (p.isAccepted) inbox += 1;
      else requests += 1;
    }
  }
  return { inbox, requests };
}

/* ── Archive, mute, delete for me, search, alerts ───────────── */

/** The viewer's own side of a conversation, or a "not found" error. */
async function mySide(viewerId: string, conversationId: string) {
  const p = await prisma.conversationParticipant.findFirst({ where: { conversationId, userId: viewerId } });
  if (!p) throw new Error("Conversation not found");
  return p;
}

/**
 * Archive / unarchive. Only an accepted thread can be archived: on a
 * pending request, `archivedAt` already means "declined".
 */
export async function setArchived(viewerId: string, conversationId: string, archived: boolean): Promise<void> {
  const p = await mySide(viewerId, conversationId);
  if (!p.isAccepted) throw new Error(archived ? "Accept or decline the request first." : "There's nothing to unarchive.");
  await prisma.conversationParticipant.update({
    where: { id: p.id },
    data: { archivedAt: archived ? (p.archivedAt ?? new Date()) : null },
  });
}

/** Mute / unmute: no push and no pop-up while muted, still counted as unread. */
export async function setMuted(viewerId: string, conversationId: string, muted: boolean): Promise<void> {
  const p = await mySide(viewerId, conversationId);
  await prisma.conversationParticipant.update({
    where: { id: p.id },
    data: { mutedAt: muted ? (p.mutedAt ?? new Date()) : null },
  });
}

/**
 * "Delete conversation" for the viewer only. Everything up to now is
 * hidden from them, the thread leaves their lists, and it comes back
 * (empty but for what is new) when the next message arrives. The other
 * person keeps every message; nothing is deleted from the database,
 * which also keeps a reported message available to moderators.
 */
export async function clearConversation(viewerId: string, conversationId: string): Promise<void> {
  const p = await mySide(viewerId, conversationId);
  const now = new Date();
  await prisma.conversationParticipant.update({
    where: { id: p.id },
    // A deleted thread returns to the inbox, not the Archived list. A
    // declined request stays declined.
    data: { clearedAt: now, lastReadAt: now, typingAt: null, ...(p.isAccepted ? { archivedAt: null } : {}) },
  });
}

export interface DmSearchHit {
  conversation: ConversationSummary;
  /** The newest message whose text matched, or null when the person's name did. */
  message: { id: string; body: string; isOwn: boolean; createdAt: string } | null;
}

const SEARCH_MIN = 2;

/**
 * Search the viewer's own conversations by the other person's name and
 * by message text. Only what the viewer can still see: not declined
 * requests, not blocked people, not deleted messages, nothing from
 * before they deleted the conversation. One hit per conversation,
 * newest first.
 */
export async function searchConversations(viewerId: string, rawQuery: string): Promise<DmSearchHit[]> {
  const q = rawQuery.trim().slice(0, 100);
  if (q.length < SEARCH_MIN) return [];

  const parts = await prisma.conversationParticipant.findMany({
    // Every thread except declined requests.
    where: { userId: viewerId, OR: [{ isAccepted: true }, { archivedAt: null }] },
    include: { conversation: true },
    orderBy: { conversation: { lastMessageAt: "desc" } },
    take: 500,
  });
  if (!parts.length) return [];
  const byConvo = new Map(parts.map((p) => [p.conversationId, p]));
  const otherOf = (p: PartWithConvo) => (p.conversation.userAId === viewerId ? p.conversation.userBId : p.conversation.userAId);

  const [nameMatches, messages] = await Promise.all([
    prisma.user.findMany({
      where: { id: { in: parts.map(otherOf) }, displayName: { contains: q } },
      select: { id: true },
    }),
    prisma.directMessage.findMany({
      where: { conversationId: { in: [...byConvo.keys()] }, deletedAt: null, body: { contains: q } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 200,
      select: { id: true, conversationId: true, senderId: true, body: true, createdAt: true },
    }),
  ]);
  const named = new Set(nameMatches.map((u) => u.id));

  // Newest visible matching message per conversation.
  const firstMatch = new Map<string, (typeof messages)[number]>();
  for (const m of messages) {
    const p = byConvo.get(m.conversationId);
    if (!p || (p.clearedAt && m.createdAt <= p.clearedAt) || firstMatch.has(m.conversationId)) continue;
    firstMatch.set(m.conversationId, m);
  }

  // `summarize` drops a thread deleted-for-me with nothing new since, so a
  // name can't bring it back (a message match is newer than clearedAt, so
  // its thread always has something new).
  const chosen = parts.filter((p) => firstMatch.has(p.conversationId) || named.has(otherOf(p))).slice(0, 30);
  const summaries = await summarize(viewerId, chosen);
  const mask = await getMasker();
  return summaries.map((c) => {
    const m = firstMatch.get(c.id);
    return {
      conversation: c,
      message: m ? { id: m.id, body: mask(m.body).slice(0, 300), isOwn: m.senderId === viewerId, createdAt: m.createdAt.toISOString() } : null,
    };
  });
}

export interface DmAlert {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string | null;
  /** Masked, cut to 140 characters; "" for a photo. */
  snippet: string;
  hasImage: boolean;
  /** The thread is a pending request for the viewer. */
  isRequest: boolean;
  createdAt: string;
}

/**
 * New incoming messages after `after`, for the website's pop-ups while
 * it is open. Leaves out muted threads, declined requests, blocked
 * people and deleted messages. With no `after`, nothing is returned —
 * only the cursor to start from — so opening the site doesn't replay
 * old messages.
 */
export async function incomingSince(
  viewerId: string,
  after: Cursor | null,
): Promise<{ messages: DmAlert[]; cursor: string }> {
  if (!after) {
    const now = new Date();
    return { messages: [], cursor: now.toISOString() };
  }
  // Muted threads are read too, so the cursor moves past their messages
  // (otherwise unmuting would pop up everything sent while muted); they
  // are dropped from what is returned below.
  const parts = await prisma.conversationParticipant.findMany({
    where: { userId: viewerId, OR: [{ isAccepted: true }, { archivedAt: null }] },
    select: { conversationId: true, isAccepted: true, mutedAt: true },
  });
  if (!parts.length) return { messages: [], cursor: encodeChatCursorOr(after) };
  const rows = await prisma.directMessage.findMany({
    where: {
      AND: [
        { conversationId: { in: parts.map((p) => p.conversationId) } },
        { senderId: { not: viewerId }, deletedAt: null },
        newerThan(after),
      ],
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: 20,
  });
  const newest = rows[rows.length - 1];
  const cursor = newest ? encodeChatCursor(newest.createdAt, newest.id) : encodeChatCursorOr(after);
  if (!rows.length) return { messages: [], cursor };

  const blocked = await getBlockedSet(viewerId);
  const byConvo = new Map(parts.map((p) => [p.conversationId, p]));
  const senders = await userMini([...new Set(rows.map((r) => r.senderId))]);
  const mask = await getMasker();
  const messages: DmAlert[] = [];
  // (A message from before a "delete conversation" can't be newer than
  // the cursor, which only moves forward, so clearedAt needs no check.)
  for (const m of rows) {
    if (blocked.has(m.senderId) || byConvo.get(m.conversationId)?.mutedAt) continue;
    const u = senders.get(m.senderId);
    messages.push({
      id: m.id,
      conversationId: m.conversationId,
      senderId: m.senderId,
      senderName: mask(u?.displayName ?? "Member"),
      senderAvatar: u?.avatarUrl ?? null,
      snippet: mask(m.body).slice(0, 140),
      hasImage: !!m.imageUrl,
      isRequest: !byConvo.get(m.conversationId)?.isAccepted,
      createdAt: m.createdAt.toISOString(),
    });
  }
  return { messages, cursor };
}

function encodeChatCursorOr(c: Cursor): string {
  return c.id ? encodeChatCursor(c.at, c.id) : c.at.toISOString();
}

function encodeCursor(row: { createdAt: Date; id: string }): string {
  return Buffer.from(`${row.createdAt.toISOString()}|${row.id}`).toString("base64url");
}
function decodeCursor(c: string): { createdAt: Date; id: string } | null {
  try {
    const [iso, id] = Buffer.from(c, "base64url").toString("utf8").split("|");
    const d = new Date(iso);
    if (!id || Number.isNaN(d.getTime())) return null;
    return { createdAt: d, id };
  } catch {
    return null;
  }
}
