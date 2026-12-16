/**
 * Appeals against a ban or suspension (PDF 9, "account suspension and appeal
 * workflows"). A banned or suspended member can't sign in, so they couldn't
 * open a ticket. Signing in with the RIGHT password now hands back a short
 * appeal token instead of a session: it opens one page (/appeal) with the
 * reason, a form to appeal, and the team's replies. Nothing else.
 *
 * The token is HMAC-signed with USER_SESSION_SECRET, says only who it is for
 * and until when (30 minutes), and grants nothing but the appeal.
 */
import { createHmac, timingSafeEqual } from "crypto";
import { prisma } from "./db";
import { createForAdminsAllowed } from "./admin-notifications";
import { newRef } from "./support";

const TTL_MS = 30 * 60_000;
const secret = () => `${process.env.USER_SESSION_SECRET ?? "dev-user-fallback-do-not-use-in-production"}:account-appeal-v1`;
const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");

export function appealToken(userId: string): string {
  const payload = `${userId}.${Date.now() + TTL_MS}`;
  return `${Buffer.from(payload).toString("base64url")}.${sign(payload)}`;
}

/** The member the token is for, or null when it is forged or expired. */
export function readAppealToken(token: unknown): string | null {
  if (typeof token !== "string" || token.length > 400) return null;
  const [p, sig] = token.split(".");
  if (!p || !sig) return null;
  const payload = Buffer.from(p, "base64url").toString();
  const want = Buffer.from(sign(payload));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  const [userId, exp] = payload.split(".");
  if (!userId || !(Number(exp) > Date.now())) return null;
  return userId;
}

export interface AccountAppealState {
  status: "BANNED" | "SUSPENDED" | "ACTIVE";
  reason: string | null;
  until: string | null;
  appeal: { ref: string; status: string; createdAt: string; replies: Array<{ from: "MEMBER" | "TEAM"; body: string; at: string }> } | null;
}

export async function accountAppealState(userId: string): Promise<AccountAppealState | null> {
  const u = await prisma.user.findUnique({
    where: { id: userId },
    select: { bannedAt: true, banReason: true, suspendedUntil: true, suspendedReason: true },
  });
  if (!u) return null;
  const suspended = !!u.suspendedUntil && u.suspendedUntil > new Date();
  const t = await prisma.supportTicket.findFirst({
    where: { userId, kind: "APPEAL", targetType: "ACCOUNT" },
    orderBy: { createdAt: "desc" },
    select: {
      ref: true,
      status: true,
      createdAt: true,
      messages: { where: { internal: false }, orderBy: { createdAt: "asc" }, take: 50, select: { authorType: true, body: true, createdAt: true } },
    },
  });
  return {
    status: u.bannedAt ? "BANNED" : suspended ? "SUSPENDED" : "ACTIVE",
    reason: u.bannedAt ? u.banReason : suspended ? u.suspendedReason : null,
    until: suspended ? u.suspendedUntil!.toISOString() : null,
    appeal: t
      ? {
          ref: t.ref,
          status: t.status,
          createdAt: t.createdAt.toISOString(),
          replies: t.messages.map((m) => ({ from: m.authorType === "MEMBER" ? "MEMBER" : "TEAM", body: m.body, at: m.createdAt.toISOString() })),
        }
      : null,
  };
}

/** File (or add to) the appeal. One open appeal per account. */
export async function submitAccountAppeal(userId: string, rawMessage: unknown): Promise<string> {
  const body = typeof rawMessage === "string" ? rawMessage.trim() : "";
  if (body.length < 20) throw new Error("Tell us why the decision should be changed (at least 20 characters).");
  if (body.length > 5000) throw new Error("Keep it under 5000 characters.");
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { displayName: true, bannedAt: true, suspendedUntil: true } });
  if (!u) throw new Error("That account no longer exists.");
  if (!u.bannedAt && !(u.suspendedUntil && u.suspendedUntil > new Date())) throw new Error("Your account isn't banned or suspended any more. Sign in again.");
  const openKey = `ACCOUNT:${userId}`;
  const open = await prisma.supportTicket.findFirst({ where: { userId, openKey }, select: { id: true, ref: true } });
  const now = new Date();
  if (open) {
    await prisma.supportTicket.update({
      where: { id: open.id },
      data: { lastMessageAt: now, memberReadAt: now, status: "OPEN", messages: { create: { authorType: "MEMBER", authorName: u.displayName.slice(0, 120), body } } },
    });
    return open.ref;
  }
  const ref = newRef();
  await prisma.supportTicket.create({
    data: {
      ref,
      userId,
      kind: "APPEAL",
      subject: u.bannedAt ? "Appeal against my ban" : "Appeal against my suspension",
      targetType: "ACCOUNT",
      targetId: userId,
      openKey,
      priority: "HIGH",
      lastMessageAt: now,
      memberReadAt: now,
      messages: { create: { authorType: "MEMBER", authorName: u.displayName.slice(0, 120), body } },
    },
  });
  await createForAdminsAllowed(["support.manage", "members.manage"], {
    type: "SUPPORT_TICKET",
    title: u.bannedAt ? "New appeal against a ban" : "New appeal against a suspension",
    message: `${u.displayName} (${ref})`,
    actionUrl: "/admin/support",
  }).catch(() => undefined);
  return ref;
}
