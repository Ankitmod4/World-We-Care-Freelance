/**
 * Keeps a long-lived stream (Server-Sent Events) honest.
 *
 * A stream checks who is asking once, when it opens, and then can run
 * for hours. Without a re-check, a member who is banned, suspended,
 * signed out everywhere (password or email change) or removed from a
 * room keeps receiving that room's messages until they close the tab.
 *
 * `stillAllowed()` is cheap to call every tick: it only reads the
 * database every RECHECK_MS. Read straight from the row, not the
 * cookie, because cookies() isn't available once the response has
 * started streaming.
 */
import { prisma } from "./db";

const RECHECK_MS = 30_000;

export function streamGuard(opts: {
  userId: string;
  /** Admin streams check the admin account instead of the member one. */
  admin?: boolean;
  /** Anything else the stream needs, e.g. still a member of the room. */
  extra?: () => Promise<boolean>;
}): () => Promise<boolean> {
  const openedAt = Date.now();
  let checkedAt = openedAt;
  let allowed = true;

  return async () => {
    if (!allowed) return false;
    if (Date.now() - checkedAt < RECHECK_MS) return true;
    checkedAt = Date.now();
    try {
      allowed = opts.admin ? await adminOk(opts.userId, openedAt) : await memberOk(opts.userId, openedAt);
      if (allowed && opts.extra) allowed = await opts.extra();
    } catch {
      // A database hiccup shouldn't drop every open stream; the next
      // check decides.
      return true;
    }
    return allowed;
  };
}

async function memberOk(userId: string, openedAt: number): Promise<boolean> {
  const row = await prisma.user.findUnique({
    where: { id: userId },
    select: { isActive: true, bannedAt: true, suspendedUntil: true, sessionsValidFrom: true },
  });
  if (!row || !row.isActive || row.bannedAt) return false;
  if (row.suspendedUntil && row.suspendedUntil > new Date()) return false;
  // Sessions cut after this stream opened: the cookie that opened it
  // was issued before the cut, so it no longer counts.
  if (row.sessionsValidFrom && row.sessionsValidFrom.getTime() > openedAt) return false;
  return true;
}

async function adminOk(adminId: string, openedAt: number): Promise<boolean> {
  const row = await prisma.adminUser.findUnique({
    where: { id: adminId },
    select: { isActive: true, sessionsValidFrom: true },
  });
  if (!row || !row.isActive) return false;
  if (row.sessionsValidFrom && row.sessionsValidFrom.getTime() > openedAt) return false;
  return true;
}
