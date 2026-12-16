/**
 * Which notifications reach a member by push and by email
 * (docs/features/notifications.md).
 *
 * Notifications are grouped (social, messages, events…). A member can
 * switch push and email off per group. The in-app list always keeps
 * every notification, so nothing is lost by muting: it only stops the
 * phone buzzing or the inbox filling.
 *
 * Two things can't be muted: crisis alerts (someone may be in danger)
 * and SYSTEM messages (account and security notices).
 */

import type { Prisma, UserNotifType } from "@prisma/client";
import { prisma } from "./db";

export const NOTIF_GROUPS = [
  "social",
  "messages",
  "events",
  "submissions",
  "confessions",
  "money",
  "cavalry",
  "education",
  "account",
  "announcements",
] as const;
export type NotifGroup = (typeof NOTIF_GROUPS)[number];

const GROUP_OF: Partial<Record<UserNotifType, NotifGroup>> = {
  POST_LIKE: "social",
  POST_COMMENT: "social",
  COMMENT_REPLY: "social",
  FOLLOW: "social",
  CHAT_REPLY: "messages",
  CHAT_MENTION: "messages",
  CHAT_REACTION: "messages",
  DIRECT_MESSAGE: "messages",
  EVENT_APPROVED: "events",
  EVENT_REJECTED: "events",
  EVENT_CANCELLED: "events",
  EVENT_UPDATED: "events",
  EVENT_REMINDER: "events",
  PLACE_APPROVED: "submissions",
  PLACE_REJECTED: "submissions",
  PETITION_APPROVED: "submissions",
  PETITION_REJECTED: "submissions",
  CAMPAIGN_APPROVED: "submissions",
  CAMPAIGN_REJECTED: "submissions",
  TOWN_HERO_APPROVED: "submissions",
  TOWN_HERO_REJECTED: "submissions",
  CONFESSION_UPDATE: "confessions",
  GROUP_UPDATE: "submissions",
  DONATION_RECEIVED: "money",
  PAYOUT_APPROVED: "money",
  PAYOUT_PAID: "money",
  PAYOUT_REJECTED: "money",
  AID_UPDATE: "cavalry",
  COURSE_UPDATE: "education",
  CLASS_REMINDER: "education",
  VERIFICATION_UPDATE: "account",
  SUPPORT_UPDATE: "account",
  ANNOUNCEMENT: "announcements",
  // CRISIS_ALERT and SYSTEM have no group: they always go through.
};

/** Which groups ever send email (the others only have a push switch). */
export const EMAIL_GROUPS: NotifGroup[] = [
  "social",
  "events",
  "confessions",
  "money",
  "cavalry",
  "education",
  "account",
  "announcements",
];

/**
 * Email that is OFF until the member turns it on: the chatty kinds
 * (comments, replies, activity on a confession). Even when on, these
 * send at most one email an hour per conversation (claimEmailSlot).
 */
export const EMAIL_OFF_BY_DEFAULT: NotifGroup[] = ["social", "confessions"];

export function groupOf(type: UserNotifType): NotifGroup | null {
  return GROUP_OF[type] ?? null;
}

export interface NotificationPrefs {
  push: Record<NotifGroup, boolean>;
  email: Record<NotifGroup, boolean>;
}

function parse(raw: Prisma.JsonValue | null | undefined): NotificationPrefs {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const side = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
  const push = side(obj.push);
  const email = side(obj.email);
  const out: NotificationPrefs = { push: {} as Record<NotifGroup, boolean>, email: {} as Record<NotifGroup, boolean> };
  for (const g of NOTIF_GROUPS) {
    // Confessions used to sit under "Your submissions": a member who
    // muted that push before the split keeps it muted.
    const pushed = g === "confessions" && push[g] === undefined ? push.submissions : push[g];
    out.push[g] = pushed !== false;
    out.email[g] = !EMAIL_GROUPS.includes(g) ? false : EMAIL_OFF_BY_DEFAULT.includes(g) ? email[g] === true : email[g] !== false;
  }
  return out;
}

export async function getNotificationPrefs(userId: string): Promise<NotificationPrefs> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { notificationPrefs: true } });
  return parse(u?.notificationPrefs);
}

/** Merge `{ push?: {group: bool}, email?: {group: bool} }` into the member's settings. */
export async function saveNotificationPrefs(userId: string, input: unknown): Promise<NotificationPrefs> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { notificationPrefs: true } });
  const raw = u?.notificationPrefs && typeof u.notificationPrefs === "object" && !Array.isArray(u.notificationPrefs) ? u.notificationPrefs : {};
  const current = parse(u?.notificationPrefs);
  const body = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  for (const channel of ["push", "email"] as const) {
    const side = body[channel];
    if (!side || typeof side !== "object") continue;
    for (const [k, v] of Object.entries(side as Record<string, unknown>)) {
      if (!(NOTIF_GROUPS as readonly string[]).includes(k) || typeof v !== "boolean") continue;
      if (channel === "email" && !EMAIL_GROUPS.includes(k as NotifGroup)) continue;
      current[channel][k as NotifGroup] = v;
    }
  }
  // Anything else kept there (the email throttle's stamps) stays.
  await prisma.user.update({
    where: { id: userId },
    data: { notificationPrefs: { ...(raw as Record<string, unknown>), ...current } as unknown as Prisma.InputJsonValue },
  });
  return current;
}

/**
 * The members (of `userIds`) who still want `type` by `channel`.
 * One query for the lot; members with no saved settings get the
 * defaults (every push, and email except the chatty groups).
 */
export async function wantedBy(userIds: string[], type: UserNotifType, channel: "push" | "email"): Promise<string[]> {
  const group = groupOf(type);
  if (!group || !userIds.length) return userIds;
  const rows = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, notificationPrefs: true },
  });
  const muted = new Set(rows.filter((r) => !parse(r.notificationPrefs)[channel][group]).map((r) => r.id));
  return userIds.filter((id) => !muted.has(id));
}

const STAMPS = "emailSent";
const HOUR_MS = 60 * 60_000;

/**
 * Claim the one email `userId` may get about `thread` in this window
 * (an hour by default). True: send it. False: one already went out.
 *
 * The stamp is kept with the member's settings (User.notificationPrefs,
 * under "emailSent", hashed thread → epoch seconds), and the claim is a
 * single conditional UPDATE, so two comments arriving together, or two
 * servers, still send one email. Old stamps are pruned as new ones land.
 */
export async function claimEmailSlot(userId: string, thread: string, windowMs = HOUR_MS): Promise<boolean> {
  const { createHash } = await import("node:crypto");
  const key = createHash("sha1").update(thread).digest("hex").slice(0, 16);
  const path = `$.${STAMPS}."${key}"`;
  const now = Math.floor(Date.now() / 1000);
  const before = now - Math.floor(windowMs / 1000);
  const changed = await prisma.$executeRaw`
    UPDATE users
    SET notificationPrefs = JSON_SET(
      CASE
        WHEN JSON_TYPE(JSON_EXTRACT(COALESCE(notificationPrefs, JSON_OBJECT()), ${`$.${STAMPS}`})) = 'OBJECT'
          THEN COALESCE(notificationPrefs, JSON_OBJECT())
        ELSE JSON_SET(COALESCE(notificationPrefs, JSON_OBJECT()), ${`$.${STAMPS}`}, JSON_OBJECT())
      END,
      ${path}, ${now})
    WHERE id = ${userId}
      AND COALESCE(CAST(JSON_UNQUOTE(JSON_EXTRACT(notificationPrefs, ${path})) AS UNSIGNED), 0) <= ${before}`;
  if (changed === 0) return false;
  void pruneStamps(userId, now - 6 * 3600).catch(() => undefined);
  return true;
}

/** Drop stamps older than `olderThan` once there are more than a few. */
async function pruneStamps(userId: string, olderThan: number): Promise<void> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { notificationPrefs: true } });
  const raw = u?.notificationPrefs;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
  const stamps = (raw as Record<string, unknown>)[STAMPS];
  if (!stamps || typeof stamps !== "object" || Array.isArray(stamps)) return;
  const entries = Object.entries(stamps as Record<string, unknown>);
  if (entries.length <= 40) return;
  const stale = entries.filter(([, v]) => typeof v !== "number" || v < olderThan).map(([k]) => `$.${STAMPS}."${k}"`);
  if (!stale.length) return;
  // JSON_REMOVE only touches these keys, so settings saved meanwhile stay.
  for (const p of stale) {
    await prisma.$executeRaw`UPDATE users SET notificationPrefs = JSON_REMOVE(notificationPrefs, ${p}) WHERE id = ${userId}`;
  }
}
