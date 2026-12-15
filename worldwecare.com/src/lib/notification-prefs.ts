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
  CONFESSION_UPDATE: "submissions",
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
export const EMAIL_GROUPS: NotifGroup[] = ["events", "money", "education", "account"];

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
    out.push[g] = push[g] !== false;
    out.email[g] = EMAIL_GROUPS.includes(g) ? email[g] !== false : false;
  }
  return out;
}

export async function getNotificationPrefs(userId: string): Promise<NotificationPrefs> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { notificationPrefs: true } });
  return parse(u?.notificationPrefs);
}

/** Merge `{ push?: {group: bool}, email?: {group: bool} }` into the member's settings. */
export async function saveNotificationPrefs(userId: string, input: unknown): Promise<NotificationPrefs> {
  const current = await getNotificationPrefs(userId);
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
  await prisma.user.update({ where: { id: userId }, data: { notificationPrefs: current as unknown as Prisma.InputJsonValue } });
  return current;
}

/**
 * The members (of `userIds`) who still want `type` by `channel`.
 * One query for the lot; members with no saved settings get everything.
 */
export async function wantedBy(userIds: string[], type: UserNotifType, channel: "push" | "email"): Promise<string[]> {
  const group = groupOf(type);
  if (!group || !userIds.length) return userIds;
  const rows = await prisma.user.findMany({
    where: { id: { in: userIds }, notificationPrefs: { not: undefined } },
    select: { id: true, notificationPrefs: true },
  });
  const muted = new Set(rows.filter((r) => r.notificationPrefs && !parse(r.notificationPrefs)[channel][group]).map((r) => r.id));
  return userIds.filter((id) => !muted.has(id));
}
