/**
 * Announcements: a message from the team to a group of members
 * (docs/features/notifications.md). Needs members.announce.
 *
 * Sent as an in-app notification (type ANNOUNCEMENT) and a push, which
 * members can mute under "Announcements" in their notification
 * settings, and by email to the members who allow announcement emails
 * (member-emails.ts: in the background, small batches, one at a time).
 * Every announcement is kept, and logged in the audit log.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { createManyUserNotifications } from "./notifications";
import { emailAnnouncement } from "./member-emails";
import { logAdminAction } from "./admin-action-log";
import { containsBannedWord } from "./banned-words";
import { isLocalPath } from "./local-path";

export const AUDIENCES = ["ALL", "TEACHERS", "RESPONDERS", "ORGANIZATIONS", "PARENTS", "STUDENTS"] as const;
export type Audience = (typeof AUDIENCES)[number];

export class AnnouncementError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
    this.name = "AnnouncementError";
  }
}

const ACTIVE: Prisma.UserWhereInput = { isActive: true, bannedAt: null };

function audienceWhere(a: Audience): Prisma.UserWhereInput {
  switch (a) {
    case "ALL":
      return ACTIVE;
    case "TEACHERS":
      return { ...ACTIVE, verifications: { some: { kind: "TEACHER", status: "APPROVED" } } };
    case "RESPONDERS":
      return { ...ACTIVE, verifications: { some: { kind: "RESPONDER", status: "APPROVED" } } };
    case "ORGANIZATIONS":
      return { ...ACTIVE, verifications: { some: { kind: "ORGANIZATION", status: "APPROVED" } } };
    case "PARENTS":
      return { ...ACTIVE, studentProfiles: { some: {} } };
    case "STUDENTS":
      return { ...ACTIVE, courseEnrollments: { some: { status: "ACTIVE" } } };
  }
}

export async function audienceSize(a: Audience): Promise<number> {
  return prisma.user.count({ where: audienceWhere(a) });
}

export async function audienceSizes(): Promise<Record<Audience, number>> {
  const entries = await Promise.all(AUDIENCES.map(async (a) => [a, await audienceSize(a)] as const));
  return Object.fromEntries(entries) as Record<Audience, number>;
}

function cleanLink(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "string" || v.length > 300) throw new AnnouncementError("That link isn't valid.");
  const s = v.trim();
  if (isLocalPath(s)) return s;
  try {
    const u = new URL(s);
    if (u.protocol === "https:") return u.toString();
  } catch {
    /* fall through */
  }
  throw new AnnouncementError("Use a page on the site (starting with /) or an https link.");
}

export async function sendAnnouncement(
  admin: { id: string; displayName: string },
  input: { title?: unknown; body?: unknown; actionUrl?: unknown; audience?: unknown },
) {
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const body = typeof input.body === "string" ? input.body.trim() : "";
  if (title.length < 3 || title.length > 120) throw new AnnouncementError("The title needs 3 to 120 characters.");
  if (body.length < 3 || body.length > 1000) throw new AnnouncementError("The message needs 3 to 1000 characters.");
  if (typeof input.audience !== "string" || !(AUDIENCES as readonly string[]).includes(input.audience)) {
    throw new AnnouncementError("Choose who it goes to.");
  }
  if (await containsBannedWord(`${title}\n${body}`)) throw new AnnouncementError("The announcement contains a word on the banned list.");
  const audience = input.audience as Audience;
  const actionUrl = cleanLink(input.actionUrl);

  // A double click must not send it twice.
  const recent = await prisma.announcement.findFirst({
    where: { sentById: admin.id, title, createdAt: { gt: new Date(Date.now() - 10 * 60_000) } },
    select: { id: true },
  });
  if (recent) throw new AnnouncementError("You sent an announcement with this title a few minutes ago.");

  const row = await prisma.announcement.create({
    data: { title, body, actionUrl, audience, sentById: admin.id, sentByName: admin.displayName.slice(0, 120) },
  });

  let sent = 0;
  let cursor: string | undefined;
  const where = audienceWhere(audience);
  for (;;) {
    const batch = await prisma.user.findMany({
      where,
      select: { id: true },
      orderBy: { id: "asc" },
      take: 1000,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });
    if (!batch.length) break;
    await createManyUserNotifications(
      batch.map((u) => u.id),
      { type: "ANNOUNCEMENT", title, body, actionUrl },
    );
    sent += batch.length;
    cursor = batch[batch.length - 1].id;
    if (batch.length < 1000) break;
  }
  await prisma.announcement.update({ where: { id: row.id }, data: { recipientCount: sent } });
  emailAnnouncement(where, { title, body, actionUrl });
  await logAdminAction({
    adminId: admin.id,
    action: "ANNOUNCEMENT_SENT",
    meta: { announcementId: row.id, audience, recipients: sent, title },
  });
  return { id: row.id, recipients: sent };
}

export async function listAnnouncements(page = 1, perPage = 25) {
  const [rows, total] = await Promise.all([
    prisma.announcement.findMany({ orderBy: { createdAt: "desc" }, skip: (page - 1) * perPage, take: perPage }),
    prisma.announcement.count(),
  ]);
  return {
    total,
    page,
    perPage,
    items: rows.map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body,
      actionUrl: r.actionUrl,
      audience: r.audience as Audience,
      sentByName: r.sentByName,
      recipientCount: r.recipientCount,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}
