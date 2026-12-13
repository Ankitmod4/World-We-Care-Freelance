/**
 * Content warnings and the age limit (module 7, requirement "Raw and
 * uncensored content"; docs/features/content-warnings.md).
 *
 * Posts, live streams and help requests can be marked SENSITIVE: they
 * may show injury, violence, accidents or death. The author ticks it,
 * First Responders broadcasts start with it ticked, and a moderator can
 * set it (then it is LOCKED: the author can't untick it).
 *
 * How it is shown depends on the viewer:
 *   • signed out → SIGN_IN. Accounts are for people aged 18 or over
 *     (the terms), so signing in is the age check. Photos and videos are
 *     not sent at all; the apps show "Sign in to see this".
 *   • a member who chose WARN (the default) → WARN: blurred behind
 *     "Sensitive content: tap to view".
 *   • SHOW → NONE: shown straight away, with a small label.
 *   • HIDE → left out of feeds and lists; opened directly it is WARN.
 *   • the author always sees their own as NONE.
 */

import type { SensitiveContentPref } from "@prisma/client";
import { prisma } from "./db";
import { allows, type AdminAccess, type AdminPermission } from "./admin-permissions";
import { logAdminAction } from "./admin-action-log";
import { createUserNotification } from "./notifications";

export type ContentGate = "NONE" | "WARN" | "SIGN_IN";
/** null = signed out. */
export type ViewerPref = SensitiveContentPref | null;

export const SENSITIVE_PREFS: SensitiveContentPref[] = ["WARN", "SHOW", "HIDE"];

export async function viewerPref(viewerId?: string | null): Promise<ViewerPref> {
  if (!viewerId) return null;
  const u = await prisma.user.findUnique({ where: { id: viewerId }, select: { sensitiveContent: true } });
  return u?.sensitiveContent ?? "WARN";
}

export function gateFor(sensitive: boolean, pref: ViewerPref | undefined, isOwn: boolean): ContentGate {
  if (!sensitive || isOwn) return "NONE";
  if (pref === null) return "SIGN_IN";
  return pref === "SHOW" ? "NONE" : "WARN";
}

/** Whether lists should leave sensitive items out for this viewer. */
export function hidesSensitive(pref: ViewerPref | undefined): boolean {
  return pref === "HIDE";
}

/* ── the member's setting ────────────────────────────────────── */

export async function getSensitiveSetting(userId: string): Promise<{ pref: SensitiveContentPref }> {
  return { pref: (await viewerPref(userId)) ?? "WARN" };
}

export async function setSensitiveSetting(userId: string, pref: unknown): Promise<{ pref: SensitiveContentPref }> {
  if (typeof pref !== "string" || !(SENSITIVE_PREFS as string[]).includes(pref)) {
    throw new SensitiveError("Choose how sensitive content is shown.");
  }
  await prisma.user.update({ where: { id: userId }, data: { sensitiveContent: pref as SensitiveContentPref } });
  return { pref: pref as SensitiveContentPref };
}

/* ── marking content ─────────────────────────────────────────── */

export class SensitiveError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export type SensitiveKind = "post" | "stream" | "aid";
const KINDS: SensitiveKind[] = ["post", "stream", "aid"];

type Target = { ownerId: string | null; sensitive: boolean; sensitiveLocked: boolean; title: string; url: string; section?: "RESCUE" | "FIRST_RESPONDERS" };

async function findTarget(kind: unknown, id: unknown): Promise<{ kind: SensitiveKind; id: string; t: Target }> {
  if (typeof kind !== "string" || !(KINDS as string[]).includes(kind)) throw new SensitiveError("Unknown kind of content.");
  if (typeof id !== "string" || !id) throw new SensitiveError("That isn't there any more.", 404);
  const k = kind as SensitiveKind;
  if (k === "post") {
    const p = await prisma.post.findUnique({ where: { id }, select: { authorId: true, sensitive: true, sensitiveLocked: true, body: true } });
    if (!p) throw new SensitiveError("That post isn't there any more.", 404);
    return { kind: k, id, t: { ownerId: p.authorId, sensitive: p.sensitive, sensitiveLocked: p.sensitiveLocked, title: p.body.slice(0, 60) || "your post", url: `/posts/${id}` } };
  }
  if (k === "stream") {
    const s = await prisma.liveStream.findFirst({ where: { OR: [{ id }, { slug: id }] }, select: { id: true, slug: true, ownerUserId: true, sensitive: true, sensitiveLocked: true, title: true } });
    if (!s) throw new SensitiveError("That broadcast isn't there any more.", 404);
    return { kind: k, id: s.id, t: { ownerId: s.ownerUserId, sensitive: s.sensitive, sensitiveLocked: s.sensitiveLocked, title: s.title, url: `/live/${s.slug}` } };
  }
  const a = await prisma.aidRequest.findUnique({ where: { id }, select: { authorId: true, sensitive: true, sensitiveLocked: true, title: true, section: true } });
  if (!a) throw new SensitiveError("That request isn't there any more.", 404);
  return { kind: k, id, t: { ownerId: a.authorId, sensitive: a.sensitive, sensitiveLocked: a.sensitiveLocked, title: a.title, url: `/cavalry/requests/${id}`, section: a.section } };
}

async function write(kind: SensitiveKind, id: string, data: { sensitive: boolean; sensitiveLocked?: boolean }) {
  if (kind === "post") await prisma.post.update({ where: { id }, data });
  else if (kind === "stream") await prisma.liveStream.update({ where: { id }, data });
  else await prisma.aidRequest.update({ where: { id }, data });
}

/** The author ticks or unticks the warning on their own content. */
export async function setOwnSensitive(userId: string, kind: unknown, id: unknown, on: unknown) {
  if (typeof on !== "boolean") throw new SensitiveError("sensitive must be true or false.");
  const { kind: k, id: realId, t } = await findTarget(kind, id);
  if (!t.ownerId || t.ownerId !== userId) throw new SensitiveError("Only the person who posted it can change that.", 403);
  if (!on && t.sensitiveLocked) {
    throw new SensitiveError("A moderator added this warning, so it can't be removed. Contact Support if you think it's wrong.", 403);
  }
  await write(k, realId, { sensitive: on });
  return { sensitive: on, sensitiveLocked: t.sensitiveLocked };
}

/** Which permission lets an admin change the warning on this content. */
function permissionFor(kind: SensitiveKind, t: Target): AdminPermission {
  if (kind === "post") return "community.posts";
  if (kind === "stream") return "live.moderate";
  // Same as aid-admin SECTION_PERMISSION (not imported: aid-requests imports this file).
  return t.section === "FIRST_RESPONDERS" ? "responders.manage" : "rescue.manage";
}

/**
 * A moderator adds (and locks) or removes the warning. The author is
 * told. Logged as CONTENT_MARKED_SENSITIVE / CONTENT_UNMARKED_SENSITIVE.
 */
export async function setSensitiveAdmin(
  admin: AdminAccess & { id: string },
  kind: unknown,
  id: unknown,
  on: unknown,
  rawReason: unknown,
) {
  if (typeof on !== "boolean") throw new SensitiveError("sensitive must be true or false.");
  const { kind: k, id: realId, t } = await findTarget(kind, id);
  if (!allows(admin, permissionFor(k, t))) throw new SensitiveError("Your role can't change warnings on this.", 403);
  const reason = typeof rawReason === "string" ? rawReason.trim().slice(0, 500) : "";
  await write(k, realId, { sensitive: on, sensitiveLocked: on });
  const what = k === "post" ? "post" : k === "stream" ? "broadcast" : "request";
  await logAdminAction({
    adminId: admin.id,
    action: on ? "CONTENT_MARKED_SENSITIVE" : "CONTENT_UNMARKED_SENSITIVE",
    targetUserId: t.ownerId ?? undefined,
    reason: reason || undefined,
    meta: { kind: k, id: realId },
    userFacingMessage: on
      ? `A moderator added a content warning to your ${what}.`
      : `A moderator removed the content warning from your ${what}.`,
  });
  if (on && t.ownerId) {
    await createUserNotification({
      userId: t.ownerId,
      type: "SYSTEM",
      title: `A content warning was added to your ${what}`,
      body: `"${t.title.slice(0, 60)}" may show something upsetting, so members now see a warning first.${reason ? ` ${reason}` : ""}`,
      actionUrl: t.url,
    }).catch(() => undefined);
  }
  return { sensitive: on, sensitiveLocked: on };
}
