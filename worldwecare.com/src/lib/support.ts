/**
 * Support tickets, complaints, payment disputes and appeals
 * (docs/features/support.md).
 *
 * One ticket system for everything a member needs from the team:
 *   SUPPORT    "I need help with…"
 *   COMPLAINT  about a member, a teacher, a course or the service
 *   DISPUTE    about a payment, a refund or a payout (optionally one donation)
 *   APPEAL     against a moderation decision on the member's own content
 *              or account. Only real decisions can be appealed: the
 *              target must belong to the member and be in a removed,
 *              rejected or blocked state. One open appeal per decision.
 *
 * A ticket is a conversation. The team (support.manage) answers, adds
 * staff-only notes, assigns it, sets its priority and resolves it. A
 * member's reply to a resolved ticket reopens it.
 */

import type { Prisma, SupportTicketKind, SupportTicketPriority, SupportTicketStatus } from "@prisma/client";
import { randomBytes } from "crypto";
import { prisma } from "./db";
import { allows, cleanPermissions, ESCALATION_TEAMS, type AdminAccess, type AdminPermission } from "./admin-permissions";
import { createForAdminsAllowed } from "./admin-notifications";
import { createUserNotification } from "./notifications";
import { logAdminAction } from "./admin-action-log";

export class SupportError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
    this.name = "SupportError";
  }
}

export const TICKET_KINDS: SupportTicketKind[] = ["SUPPORT", "COMPLAINT", "DISPUTE", "APPEAL"];
export const TICKET_CATEGORIES = [
  "ACCOUNT",
  "PAYMENT",
  "REFUND",
  "PAYOUT",
  "COURSE",
  "SAFETY",
  "CONTENT",
  "TECHNICAL",
  "OTHER",
  /** A complaint about a teacher (the Report button on a teacher's page). */
  "TEACHER",
] as const;
export const APPEAL_TARGETS = [
  "POST",
  "CONFESSION",
  "CONFESSION_BLOCK",
  "AID_REQUEST",
  "COURSE",
  "VERIFICATION",
  "STREAMING",
] as const;
export type AppealTarget = (typeof APPEAL_TARGETS)[number];

export const SUPPORT_LIMITS = {
  subjectMin: 5,
  subjectMax: 160,
  bodyMin: 10,
  bodyMax: 5000,
  openTicketsMax: 10,
} as const;

const OPEN_STATES: SupportTicketStatus[] = ["OPEN", "WAITING_MEMBER"];

function text(v: unknown, field: string, min: number, max: number): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (s.length < min) throw new SupportError(min <= 1 ? `${field} is required.` : `${field} needs at least ${min} characters.`);
  if (s.length > max) throw new SupportError(`Keep the ${field.toLowerCase()} under ${max} characters.`);
  return s;
}

export function newRef(): string {
  // No 0/O/1/I: it gets read out over the phone.
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = randomBytes(6);
  return `T-${Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("")}`;
}

/* ── what can be appealed ────────────────────────────────────── */

export interface AppealableDecision {
  targetType: AppealTarget;
  targetId: string;
  /** What the member sees in the picker. */
  label: string;
  /** The reason the team gave, if any. */
  reason: string | null;
  decidedAt: string | null;
  /** An appeal about it is already open. */
  appealOpen: boolean;
}

/** Decisions the member can appeal right now. */
export async function listAppealable(userId: string): Promise<AppealableDecision[]> {
  const [user, posts, confessions, aid, courses, verifications, open] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { canStream: true, confessionsBlockedAt: true, confessionsBlockedReason: true },
    }),
    prisma.post.findMany({
      where: { authorId: userId, status: "REMOVED" },
      orderBy: { updatedAt: "desc" },
      take: 20,
      select: { id: true, body: true, removedReason: true, updatedAt: true },
    }),
    prisma.confession.findMany({
      where: { authorId: userId, status: { in: ["REMOVED", "REJECTED"] } },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, body: true, status: true, reviewedAt: true, createdAt: true },
    }),
    prisma.aidRequest.findMany({
      where: { authorId: userId, status: "REMOVED" },
      orderBy: { updatedAt: "desc" },
      take: 20,
      select: { id: true, title: true, removedReason: true, removedAt: true },
    }),
    prisma.course.findMany({
      where: { teacherId: userId, status: { in: ["REMOVED", "REJECTED"] } },
      orderBy: { updatedAt: "desc" },
      take: 20,
      select: { id: true, title: true, status: true, reviewNote: true, reviewedAt: true },
    }),
    prisma.verificationApplication.findMany({
      where: { userId, status: { in: ["REJECTED", "SUSPENDED"] } },
      select: { id: true, kind: true, status: true, decisionNote: true, decidedAt: true },
    }),
    prisma.supportTicket.findMany({
      where: { userId, kind: "APPEAL", status: { in: OPEN_STATES } },
      select: { targetType: true, targetId: true },
    }),
  ]);
  const openSet = new Set(open.map((o) => `${o.targetType}:${o.targetId}`));
  const out: AppealableDecision[] = [];
  const push = (d: Omit<AppealableDecision, "appealOpen">) => out.push({ ...d, appealOpen: openSet.has(`${d.targetType}:${d.targetId}`) });
  const clip = (s: string) => (s.length > 80 ? `${s.slice(0, 79)}…` : s);
  for (const p of posts) push({ targetType: "POST", targetId: p.id, label: `Post: "${clip(p.body)}"`, reason: p.removedReason, decidedAt: p.updatedAt.toISOString() });
  for (const c of confessions) {
    push({
      targetType: "CONFESSION",
      targetId: c.id,
      label: `Confession: "${clip(c.body)}"`,
      reason: null,
      decidedAt: (c.reviewedAt ?? c.createdAt).toISOString(),
    });
  }
  if (user?.confessionsBlockedAt) {
    push({
      targetType: "CONFESSION_BLOCK",
      targetId: userId,
      label: "Blocked from posting on the Confession Wall",
      reason: user.confessionsBlockedReason,
      decidedAt: user.confessionsBlockedAt.toISOString(),
    });
  }
  for (const a of aid) push({ targetType: "AID_REQUEST", targetId: a.id, label: `Help request: "${clip(a.title)}"`, reason: a.removedReason, decidedAt: a.removedAt?.toISOString() ?? null });
  for (const c of courses) {
    push({
      targetType: "COURSE",
      targetId: c.id,
      label: `Course ${c.status === "REMOVED" ? "taken down" : "sent back"}: "${clip(c.title)}"`,
      reason: c.reviewNote,
      decidedAt: c.reviewedAt?.toISOString() ?? null,
    });
  }
  for (const v of verifications) {
    push({
      targetType: "VERIFICATION",
      targetId: v.id,
      label: `${v.kind === "RESPONDER" ? "First responder" : v.kind === "TEACHER" ? "Teacher" : "Organisation"} verification ${v.status === "REJECTED" ? "turned down" : "suspended"}`,
      reason: v.decisionNote,
      decidedAt: v.decidedAt?.toISOString() ?? null,
    });
  }
  if (user && !user.canStream) {
    push({ targetType: "STREAMING", targetId: userId, label: "Going live turned off for my account", reason: null, decidedAt: null });
  }
  return out;
}

async function assertAppealable(userId: string, targetType: unknown, targetId: unknown): Promise<{ type: AppealTarget; id: string }> {
  if (typeof targetType !== "string" || !(APPEAL_TARGETS as readonly string[]).includes(targetType) || typeof targetId !== "string") {
    throw new SupportError("Choose the decision you want to appeal.");
  }
  const found = (await listAppealable(userId)).find((d) => d.targetType === targetType && d.targetId === targetId);
  if (!found) throw new SupportError("That decision can't be appealed: it isn't yours, or it has already been reversed.", 403);
  if (found.appealOpen) throw new SupportError("You already have an open appeal about this. Reply to it instead.");
  return { type: targetType as AppealTarget, id: targetId };
}

async function assertDisputable(userId: string, donationId: unknown): Promise<string | null> {
  if (donationId === undefined || donationId === null || donationId === "") return null;
  if (typeof donationId !== "string") throw new SupportError("Choose a payment.");
  const d = await prisma.donation.findUnique({ where: { id: donationId }, select: { donorUserId: true, recipientUserId: true } });
  if (!d || (d.donorUserId !== userId && d.recipientUserId !== userId)) {
    throw new SupportError("That payment isn't one of yours.", 403);
  }
  return donationId;
}

/**
 * A complaint from the Report button on a course or a teacher's page:
 * the course or teacher must exist, and can't be the member's own.
 * Returns the target id.
 */
async function assertComplainable(userId: string, category: "COURSE" | "TEACHER", targetId: unknown): Promise<string> {
  if (typeof targetId !== "string" || !targetId || targetId.length > 64) throw new SupportError("Choose what the complaint is about.");
  if (category === "COURSE") {
    const c = await prisma.course.findUnique({ where: { id: targetId }, select: { teacherId: true } });
    if (!c) throw new SupportError("That course isn't there.", 404);
    if (c.teacherId === userId) throw new SupportError("You can't complain about your own course.");
  } else {
    if (targetId === userId) throw new SupportError("You can't complain about yourself.");
    const v = await prisma.verificationApplication.findUnique({ where: { userId_kind: { userId: targetId, kind: "TEACHER" } }, select: { id: true } });
    if (!v) throw new SupportError("That teacher isn't there.", 404);
  }
  return targetId;
}

/* ── member side ─────────────────────────────────────────────── */

export interface TicketSummary {
  id: string;
  ref: string;
  kind: SupportTicketKind;
  category: string | null;
  subject: string;
  status: SupportTicketStatus;
  targetType: string | null;
  targetId: string | null;
  lastMessageAt: string;
  createdAt: string;
  /** A team reply the member hasn't opened yet. */
  unread: boolean;
}

export interface TicketMessage {
  id: string;
  authorType: "MEMBER" | "ADMIN" | "SYSTEM";
  /** The team is shown as "World We Care support" plus the first name, never an email. */
  authorName: string;
  body: string;
  internal: boolean;
  createdAt: string;
}

function summary(t: {
  id: string; ref: string; kind: SupportTicketKind; category: string | null; subject: string; status: SupportTicketStatus;
  targetType: string | null; targetId: string | null; lastMessageAt: Date; createdAt: Date; memberReadAt: Date | null;
}, lastTeamAt?: Date | null): TicketSummary {
  return {
    id: t.id,
    ref: t.ref,
    kind: t.kind,
    category: t.category,
    subject: t.subject,
    status: t.status,
    targetType: t.targetType,
    targetId: t.targetId,
    lastMessageAt: t.lastMessageAt.toISOString(),
    createdAt: t.createdAt.toISOString(),
    unread: !!lastTeamAt && (!t.memberReadAt || lastTeamAt > t.memberReadAt),
  };
}

async function lastTeamReplies(ticketIds: string[]): Promise<Map<string, Date>> {
  if (!ticketIds.length) return new Map();
  const rows = await prisma.supportMessage.groupBy({
    by: ["ticketId"],
    where: { ticketId: { in: ticketIds }, authorType: { in: ["ADMIN", "SYSTEM"] }, internal: false },
    _max: { createdAt: true },
  });
  return new Map(rows.filter((r) => r._max.createdAt).map((r) => [r.ticketId, r._max.createdAt as Date]));
}

export async function listMyTickets(userId: string): Promise<TicketSummary[]> {
  const rows = await prisma.supportTicket.findMany({ where: { userId }, orderBy: { lastMessageAt: "desc" }, take: 100 });
  const team = await lastTeamReplies(rows.map((r) => r.id));
  return rows.map((r) => summary(r, team.get(r.id)));
}

export async function unreadTicketCount(userId: string): Promise<number> {
  return (await listMyTickets(userId)).filter((t) => t.unread).length;
}

export interface TicketInput {
  kind?: unknown;
  category?: unknown;
  subject?: unknown;
  body?: unknown;
  targetType?: unknown;
  targetId?: unknown;
}

export async function createTicket(user: { id: string; displayName: string }, input: TicketInput) {
  if (typeof input.kind !== "string" || !(TICKET_KINDS as string[]).includes(input.kind)) {
    throw new SupportError("Choose what this is about.");
  }
  const kind = input.kind as SupportTicketKind;
  const open = await prisma.supportTicket.count({ where: { userId: user.id, status: { in: OPEN_STATES } } });
  if (open >= SUPPORT_LIMITS.openTicketsMax) {
    throw new SupportError(`You have ${open} open requests. Please wait for those to be answered, or add to one of them.`);
  }
  const subject = text(input.subject, "Subject", SUPPORT_LIMITS.subjectMin, SUPPORT_LIMITS.subjectMax);
  const body = text(input.body, "Message", SUPPORT_LIMITS.bodyMin, SUPPORT_LIMITS.bodyMax);
  let category: string | null = null;
  let targetType: string | null = null;
  let targetId: string | null = null;
  if (kind === "APPEAL") {
    const t = await assertAppealable(user.id, input.targetType, input.targetId);
    targetType = t.type;
    targetId = t.id;
  } else {
    if (typeof input.category !== "string" || !(TICKET_CATEGORIES as readonly string[]).includes(input.category)) {
      throw new SupportError("Choose a topic.");
    }
    category = input.category;
    if (kind === "DISPUTE") {
      const donationId = await assertDisputable(user.id, input.targetId);
      if (donationId) {
        targetType = "DONATION";
        targetId = donationId;
      }
    }
    // The Report button on a course or teacher's page names it.
    if (kind === "COMPLAINT" && (category === "COURSE" || category === "TEACHER") && input.targetId) {
      targetType = category;
      targetId = await assertComplainable(user.id, category, input.targetId);
    }
  }
  const openKey = targetType && targetId ? `${targetType}:${targetId}` : null;
  if (openKey && kind === "DISPUTE") {
    const dup = await prisma.supportTicket.findFirst({ where: { userId: user.id, openKey }, select: { ref: true } });
    if (dup) throw new SupportError(`You already have an open request about this payment (${dup.ref}). Reply to it instead.`);
  }
  if (openKey && kind === "COMPLAINT") {
    const dup = await prisma.supportTicket.findFirst({ where: { userId: user.id, openKey }, select: { ref: true } });
    if (dup) throw new SupportError(`You already have an open complaint about this (${dup.ref}). Add to it instead.`);
  }
  const now = new Date();
  const t = await prisma.supportTicket.create({
    data: {
      ref: newRef(),
      userId: user.id,
      kind,
      category,
      subject,
      targetType,
      targetId,
      openKey,
      priority: kind === "DISPUTE" || category === "SAFETY" ? "HIGH" : "NORMAL",
      lastMessageAt: now,
      memberReadAt: now,
      messages: { create: { authorType: "MEMBER", authorName: user.displayName.slice(0, 120), body } },
    },
  });
  const title =
    kind === "APPEAL" ? "New appeal" : kind === "DISPUTE" ? "New payment dispute" : kind === "COMPLAINT" ? "New complaint" : "New support request";
  await createForAdminsAllowed("support.manage", {
    type: "SUPPORT_TICKET",
    title: `${title} ${t.ref}`,
    message: subject.slice(0, 120),
    actionUrl: `/admin/support/${t.id}`,
  });
  // Money questions also reach the Finance team.
  if (kind === "DISPUTE") {
    await createForAdminsAllowed("finance.donations", {
      type: "SUPPORT_TICKET",
      title: `Payment dispute ${t.ref}`,
      message: subject.slice(0, 120),
      actionUrl: `/admin/support/${t.id}`,
    });
  }
  // Course and teacher complaints also reach the Education team.
  if (kind === "COMPLAINT" && (category === "COURSE" || category === "TEACHER")) {
    await createForAdminsAllowed("education.manage", {
      type: "SUPPORT_TICKET",
      title: `${category === "TEACHER" ? "Teacher" : "Course"} complaint ${t.ref}`,
      message: subject.slice(0, 120),
      actionUrl: `/admin/support/${t.id}`,
    });
  }
  return getMyTicket(user.id, t.id);
}

export async function getMyTicket(userId: string, id: string) {
  const t = await prisma.supportTicket.findFirst({ where: { OR: [{ id }, { ref: id }], userId } });
  if (!t) throw new SupportError("That request isn't there.", 404);
  const messages = await prisma.supportMessage.findMany({
    where: { ticketId: t.id, internal: false },
    orderBy: { createdAt: "asc" },
    take: 500,
  });
  // Opening it marks the team's replies read.
  await prisma.supportTicket.update({ where: { id: t.id }, data: { memberReadAt: new Date() } });
  return {
    ticket: summary({ ...t, memberReadAt: new Date() }),
    messages: messages.map(
      (m): TicketMessage => ({
        id: m.id,
        authorType: m.authorType as TicketMessage["authorType"],
        authorName: m.authorName,
        body: m.body,
        internal: false,
        createdAt: m.createdAt.toISOString(),
      }),
    ),
    canReply: t.status !== "CLOSED",
  };
}

export async function replyToMyTicket(user: { id: string; displayName: string }, id: string, rawBody: unknown) {
  const t = await prisma.supportTicket.findFirst({ where: { OR: [{ id }, { ref: id }], userId: user.id } });
  if (!t) throw new SupportError("That request isn't there.", 404);
  if (t.status === "CLOSED") throw new SupportError("This request is closed. Open a new one if you still need help.");
  const body = text(rawBody, "Message", 1, SUPPORT_LIMITS.bodyMax);
  const now = new Date();
  // Replying to a resolved request reopens it; an appeal's open key comes back with it.
  const reopen = t.status === "RESOLVED";
  if (reopen && t.targetType && t.targetId) {
    const clash = await prisma.supportTicket.findFirst({
      where: { userId: user.id, openKey: `${t.targetType}:${t.targetId}`, NOT: { id: t.id } },
      select: { ref: true },
    });
    if (clash) throw new SupportError(`There is already an open request about this (${clash.ref}). Reply there instead.`);
  }
  await prisma.$transaction([
    prisma.supportMessage.create({ data: { ticketId: t.id, authorType: "MEMBER", authorName: user.displayName.slice(0, 120), body } }),
    prisma.supportTicket.update({
      where: { id: t.id },
      data: {
        status: "OPEN",
        lastMessageAt: now,
        memberReadAt: now,
        ...(reopen ? { resolvedAt: null, openKey: t.targetType && t.targetId ? `${t.targetType}:${t.targetId}` : null } : {}),
      },
    }),
  ]);
  const notify = t.assignedToId
    ? prisma.adminNotification
        .create({
          data: { adminId: t.assignedToId, type: "SUPPORT_TICKET", title: `${user.displayName} replied on ${t.ref}`, message: body.slice(0, 120), actionUrl: `/admin/support/${t.id}` },
        })
        .catch(() => undefined)
    : createForAdminsAllowed("support.manage", {
        type: "SUPPORT_TICKET",
        title: `${user.displayName} replied on ${t.ref}`,
        message: body.slice(0, 120),
        actionUrl: `/admin/support/${t.id}`,
      });
  await notify;
  return getMyTicket(user.id, t.id);
}

/** The member closes their own request (it's sorted). */
export async function closeMyTicket(userId: string, id: string) {
  const t = await prisma.supportTicket.findFirst({ where: { OR: [{ id }, { ref: id }], userId } });
  if (!t) throw new SupportError("That request isn't there.", 404);
  if (t.status !== "CLOSED") {
    await prisma.supportTicket.update({ where: { id: t.id }, data: { status: "CLOSED", closedAt: new Date(), openKey: null } });
  }
  return getMyTicket(userId, t.id);
}

/* ── admin side (support.manage) ─────────────────────────────── */

export const TICKET_FILTERS = ["ACTIVE", "OPEN", "WAITING_MEMBER", "RESOLVED", "CLOSED", "ALL"] as const;
export type TicketFilter = (typeof TICKET_FILTERS)[number];

function filterWhere(f: TicketFilter): Prisma.SupportTicketWhereInput {
  if (f === "ACTIVE") return { status: { in: OPEN_STATES } };
  if (f === "ALL") return {};
  return { status: f };
}

/**
 * Which tickets an admin may see: support.manage sees everything; a
 * Finance admin (finance.donations) sees payment disputes only, so the
 * team that can refund can answer them.
 */
/**
 * Which tickets an admin can see. Support sees all of them. Every other
 * team sees the complaints and appeals about its own area, and anything
 * support escalated to it:
 *   Finance            payment disputes
 *   Education          course and teacher complaints, course appeals
 *   Community          content and member complaints, post appeals
 *   Confessions        confession and wall-block appeals
 *   Live streaming     streaming-ban appeals
 *   Rescue / Responders safety complaints, help-request appeals
 */
export function ticketScope(admin: AdminAccess): Prisma.SupportTicketWhereInput | null {
  if (allows(admin, "support.manage")) return {};
  const has = (p: AdminPermission) => admin.permissions.includes(p);
  const or: Prisma.SupportTicketWhereInput[] = [];
  if (has("finance.donations")) or.push({ kind: "DISPUTE" });
  if (has("education.manage")) or.push({ kind: "COMPLAINT", category: { in: ["COURSE", "TEACHER"] } }, { kind: "APPEAL", targetType: "COURSE" });
  if (has("community.posts")) or.push({ kind: "COMPLAINT", category: { in: ["CONTENT", "ACCOUNT"] } }, { kind: "APPEAL", targetType: "POST" });
  if (has("confessions.moderate")) or.push({ kind: "APPEAL", targetType: { in: ["CONFESSION", "CONFESSION_BLOCK"] } });
  if (has("live.moderate")) or.push({ kind: "APPEAL", targetType: "STREAMING" });
  if (has("rescue.manage") || has("responders.manage")) {
    or.push({ kind: "COMPLAINT", category: "SAFETY" }, { kind: "APPEAL", targetType: "AID_REQUEST" });
  }
  const teams = ESCALATION_TEAMS.map((t) => t.key).filter(has);
  if (teams.length) or.push({ escalatedTo: { in: teams } });
  return or.length ? { OR: or } : null;
}

async function scopedTicket(admin: AdminAccess, id: string) {
  const scope = ticketScope(admin);
  if (!scope) throw new SupportError("You can't open support tickets.", 403);
  const t = await prisma.supportTicket.findFirst({ where: { AND: [{ OR: [{ id }, { ref: id }] }, scope] } });
  if (!t) throw new SupportError("That ticket isn't there.", 404);
  return t;
}

/** Admins who can be assigned tickets. */
export async function supportAgents(): Promise<{ id: string; name: string }[]> {
  const admins = await prisma.adminUser.findMany({
    where: { isActive: true },
    select: { id: true, displayName: true, role: true, teamRoles: { select: { role: { select: { permissions: true } } } } },
  });
  return admins
    .filter((a) =>
      allows(
        {
          isSuperAdmin: a.role === "OWNER",
          permissions: cleanPermissions(a.teamRoles.flatMap((t) => (Array.isArray(t.role.permissions) ? t.role.permissions : []))),
        },
        "support.manage",
      ),
    )
    .map((a) => ({ id: a.id, name: a.displayName }));
}

export async function listTicketsAdmin(
  admin: AdminAccess & { id: string },
  q: { filter?: unknown; kind?: unknown; assigned?: unknown; q?: unknown; page?: number; perPage?: number },
) {
  const filter: TicketFilter = typeof q.filter === "string" && (TICKET_FILTERS as readonly string[]).includes(q.filter) ? (q.filter as TicketFilter) : "ACTIVE";
  const kind = typeof q.kind === "string" && (TICKET_KINDS as string[]).includes(q.kind) ? (q.kind as SupportTicketKind) : null;
  const text = typeof q.q === "string" ? q.q.trim().slice(0, 100) : "";
  const scope = ticketScope(admin);
  if (!scope) throw new SupportError("You can't open support tickets.", 403);
  // The role's own limit (Finance: disputes only) can't be widened by the
  // kind filter: both have to hold.
  const base: Prisma.SupportTicketWhereInput = {
    AND: [scope, kind ? { kind } : {}],
    ...(q.assigned === "me" ? { assignedToId: admin.id } : q.assigned === "none" ? { assignedToId: null } : {}),
    ...(text
      ? { OR: [{ ref: { contains: text } }, { subject: { contains: text } }, { user: { displayName: { contains: text } } }, { user: { email: { contains: text } } }] }
      : {}),
  };
  const perPage = Math.min(100, Math.max(1, q.perPage ?? 25));
  const page = Math.max(1, q.page ?? 1);
  const where = { ...base, ...filterWhere(filter) };
  const [rows, total, counts, agents] = await Promise.all([
    prisma.supportTicket.findMany({
      where,
      // Urgent first, then whoever has waited longest.
      orderBy: filter === "ACTIVE" || filter === "OPEN" ? [{ priority: "desc" }, { lastMessageAt: "asc" }] : [{ lastMessageAt: "desc" }],
      skip: (page - 1) * perPage,
      take: perPage,
      include: { user: { select: { id: true, displayName: true, email: true } } },
    }),
    prisma.supportTicket.count({ where }),
    Promise.all(TICKET_FILTERS.map(async (f) => [f, await prisma.supportTicket.count({ where: { ...base, ...filterWhere(f) } })] as const)),
    supportAgents(),
  ]);
  const agentName = new Map(agents.map((a) => [a.id, a.name]));
  return {
    filter,
    counts: Object.fromEntries(counts) as Record<TicketFilter, number>,
    total,
    page,
    perPage,
    agents,
    items: rows.map((r) => ({
      id: r.id,
      ref: r.ref,
      kind: r.kind,
      category: r.category,
      subject: r.subject,
      status: r.status,
      priority: r.priority,
      targetType: r.targetType,
      escalatedTo: r.escalatedTo,
      member: { id: r.user.id, name: r.user.displayName, email: r.user.email },
      assignedTo: r.assignedToId ? { id: r.assignedToId, name: agentName.get(r.assignedToId) ?? "Former admin" } : null,
      lastMessageAt: r.lastMessageAt.toISOString(),
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

/** Where an admin goes to look at what a ticket is about. */
function targetLink(type: string | null, id: string | null, userId: string): string | null {
  if (!type || !id) return null;
  switch (type) {
    case "POST":
      return `/admin/posts?q=${encodeURIComponent(id)}`;
    case "CONFESSION":
      return `/admin/confessions/${id}`;
    case "CONFESSION_BLOCK":
    case "STREAMING":
    case "ACCOUNT":
      return `/admin/users/${userId}`;
    case "AID_REQUEST":
      return `/admin/cavalry/${id}`;
    case "COURSE":
      return `/admin/education/courses/${id}`;
    case "TEACHER":
      return `/admin/education/teachers/${id}`;
    case "VERIFICATION":
      return `/admin/verifications/${id}`;
    case "DONATION":
      return `/admin/donations?q=${encodeURIComponent(id)}`;
    default:
      return null;
  }
}

export async function getTicketAdmin(admin: AdminAccess, id: string) {
  const found = await scopedTicket(admin, id);
  const t = await prisma.supportTicket.findFirst({
    where: { id: found.id },
    include: {
      user: { select: { id: true, displayName: true, email: true, createdAt: true, isActive: true, bannedAt: true } },
      messages: { orderBy: { createdAt: "asc" }, take: 1000 },
    },
  });
  if (!t) throw new SupportError("That ticket isn't there.", 404);
  const [agents, history, otherTickets] = await Promise.all([
    supportAgents(),
    prisma.adminActionLog.findMany({
      where: { meta: { path: "$.ticketId", equals: t.id } },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, reason: true, meta: true, createdAt: true, admin: { select: { displayName: true } } },
    }),
    prisma.supportTicket.count({ where: { userId: t.userId, NOT: { id: t.id } } }),
  ]);
  const agentName = new Map(agents.map((a) => [a.id, a.name]));
  return {
    ticket: {
      id: t.id,
      ref: t.ref,
      kind: t.kind,
      category: t.category,
      subject: t.subject,
      status: t.status,
      priority: t.priority,
      targetType: t.targetType,
      targetId: t.targetId,
      targetLink: targetLink(t.targetType, t.targetId, t.userId),
      escalatedTo: t.escalatedTo,
      escalatedAt: t.escalatedAt?.toISOString() ?? null,
      assignedTo: t.assignedToId ? { id: t.assignedToId, name: agentName.get(t.assignedToId) ?? "Former admin" } : null,
      lastMessageAt: t.lastMessageAt.toISOString(),
      resolvedAt: t.resolvedAt?.toISOString() ?? null,
      closedAt: t.closedAt?.toISOString() ?? null,
      createdAt: t.createdAt.toISOString(),
    },
    member: {
      id: t.user.id,
      name: t.user.displayName,
      email: t.user.email,
      memberSince: t.user.createdAt.toISOString(),
      status: t.user.bannedAt ? "BANNED" : t.user.isActive ? "ACTIVE" : "DEACTIVATED",
      otherTickets,
    },
    messages: t.messages.map(
      (m): TicketMessage => ({
        id: m.id,
        authorType: m.authorType as TicketMessage["authorType"],
        authorName: m.authorName,
        body: m.body,
        internal: m.internal,
        createdAt: m.createdAt.toISOString(),
      }),
    ),
    agents,
    history: history.map((h) => ({
      id: h.id,
      reason: h.reason,
      changes: (h.meta && typeof h.meta === "object" ? (h.meta as Record<string, unknown>).changes : null) ?? null,
      adminName: h.admin?.displayName ?? "Deleted admin",
      createdAt: h.createdAt.toISOString(),
    })),
  };
}

/** The team replies (or adds a staff-only note). A reply sets WAITING_MEMBER unless a status is given. */
export async function replyAsAdmin(
  admin: AdminAccess & { id: string; displayName: string },
  id: string,
  input: { body?: unknown; internal?: unknown; status?: unknown },
) {
  const t = await scopedTicket(admin, id);
  const body = text(input.body, "Message", 1, SUPPORT_LIMITS.bodyMax);
  const internal = input.internal === true;
  const now = new Date();
  // Members see the team by first name only: "Sam from World We Care".
  const first = admin.displayName.trim().split(/\s+/)[0] || "Support";
  const authorName = internal ? admin.displayName.slice(0, 120) : `${first} from World We Care`.slice(0, 120);
  const nextStatus: SupportTicketStatus | null = internal
    ? null
    : input.status === "RESOLVED" || input.status === "CLOSED" || input.status === "OPEN"
      ? (input.status as SupportTicketStatus)
      : "WAITING_MEMBER";
  await prisma.$transaction([
    prisma.supportMessage.create({
      data: { ticketId: t.id, authorType: "ADMIN", authorAdminId: admin.id, authorName, body, internal },
    }),
    prisma.supportTicket.update({
      where: { id: t.id },
      data: {
        ...(internal ? {} : { lastMessageAt: now }),
        ...(nextStatus ? statusData(nextStatus, now) : {}),
        // Answering an unassigned ticket takes it.
        ...(!t.assignedToId && !internal ? { assignedToId: admin.id } : {}),
      },
    }),
  ]);
  if (!internal) {
    await createUserNotification({
      userId: t.userId,
      type: "SUPPORT_UPDATE",
      title: `Reply on your request ${t.ref}`,
      body: body.slice(0, 140),
      actionUrl: `/support/${t.id}`,
    });
  }
  return getTicketAdmin(admin, t.id);
}

function statusData(status: SupportTicketStatus, now: Date): Prisma.SupportTicketUpdateInput {
  return {
    status,
    resolvedAt: status === "RESOLVED" ? now : status === "OPEN" || status === "WAITING_MEMBER" ? null : undefined,
    closedAt: status === "CLOSED" ? now : status === "OPEN" || status === "WAITING_MEMBER" ? null : undefined,
    // A finished appeal or dispute frees its target for a new one.
    ...(status === "RESOLVED" || status === "CLOSED" ? { openKey: null } : {}),
  };
}

/** Status, priority or assignee. Logged. */
export async function updateTicketAdmin(
  admin: AdminAccess & { id: string },
  id: string,
  input: { status?: unknown; priority?: unknown; assignedToId?: unknown; escalateTo?: unknown; note?: unknown },
) {
  const t = await scopedTicket(admin, id);
  const data: Prisma.SupportTicketUpdateInput = {};
  const changes: Record<string, unknown> = {};
  const now = new Date();
  let escalatedTo: AdminPermission | null | undefined;
  if (input.escalateTo !== undefined) {
    const to = input.escalateTo === null || input.escalateTo === "" ? null : String(input.escalateTo);
    const team = to ? ESCALATION_TEAMS.find((x) => x.key === to) : null;
    if (to && !team) throw new SupportError("Unknown team.");
    // Support hands tickets over; the team it went to can hand it back.
    const isSupport = allows(admin, "support.manage");
    const isThatTeam = !!t.escalatedTo && admin.permissions.includes(t.escalatedTo as AdminPermission);
    if (!isSupport && !(to === null && isThatTeam)) throw new SupportError("Only support can escalate a ticket.", 403);
    if (to !== t.escalatedTo) {
      data.escalatedTo = to;
      data.escalatedAt = to ? now : null;
      changes.escalatedTo = [t.escalatedTo, to];
      escalatedTo = team ? team.key : null;
    }
  }
  if (input.status !== undefined) {
    if (typeof input.status !== "string" || !["OPEN", "WAITING_MEMBER", "RESOLVED", "CLOSED"].includes(input.status)) {
      throw new SupportError("Unknown status.");
    }
    if (input.status !== t.status) {
      if ((input.status === "OPEN" || input.status === "WAITING_MEMBER") && t.targetType && t.targetId && !t.openKey) {
        const key = `${t.targetType}:${t.targetId}`;
        const clash = await prisma.supportTicket.findFirst({ where: { userId: t.userId, openKey: key, NOT: { id: t.id } }, select: { ref: true } });
        if (clash) throw new SupportError(`The member already has an open request about this (${clash.ref}).`);
        data.openKey = key;
      }
      Object.assign(data, statusData(input.status as SupportTicketStatus, now));
      changes.status = [t.status, input.status];
    }
  }
  if (input.priority !== undefined) {
    if (typeof input.priority !== "string" || !["LOW", "NORMAL", "HIGH", "URGENT"].includes(input.priority)) {
      throw new SupportError("Unknown priority.");
    }
    if (input.priority !== t.priority) {
      data.priority = input.priority as SupportTicketPriority;
      changes.priority = [t.priority, input.priority];
    }
  }
  if (input.assignedToId !== undefined) {
    const to = input.assignedToId === null || input.assignedToId === "" ? null : String(input.assignedToId);
    if (to && !(await supportAgents()).some((a) => a.id === to)) throw new SupportError("That admin can't handle support tickets.");
    if (to !== t.assignedToId) {
      data.assignedToId = to;
      changes.assignedToId = [t.assignedToId, to];
      if (to && to !== admin.id) {
        await prisma.adminNotification
          .create({ data: { adminId: to, type: "SUPPORT_TICKET", title: `${t.ref} was assigned to you`, message: t.subject.slice(0, 120), actionUrl: `/admin/support/${t.id}` } })
          .catch(() => undefined);
      }
    }
  }
  if (Object.keys(changes).length) {
    await prisma.supportTicket.update({ where: { id: t.id }, data });
    if (escalatedTo !== undefined) {
      const note = typeof input.note === "string" ? input.note.trim().slice(0, 2000) : "";
      const label = escalatedTo ? ESCALATION_TEAMS.find((x) => x.key === escalatedTo)?.label : null;
      // A staff-only note so the next person sees why.
      await prisma.supportMessage.create({
        data: {
          ticketId: t.id,
          authorType: "ADMIN",
          authorAdminId: admin.id,
          authorName: "Escalation",
          internal: true,
          body: (escalatedTo ? `Escalated to ${label}.` : "Handed back to support.") + (note ? `\n\n${note}` : ""),
        },
      });
      await createForAdminsAllowed(escalatedTo ?? "support.manage", {
        type: "SUPPORT_TICKET",
        title: escalatedTo ? `${t.ref} was escalated to ${label}` : `${t.ref} was handed back to support`,
        message: (note || t.subject).slice(0, 120),
        actionUrl: `/admin/support/${t.id}`,
      });
    }
    await logAdminAction({
      adminId: admin.id,
      action: "SUPPORT_TICKET_UPDATED",
      targetUserId: t.userId,
      meta: { ticketId: t.id, ref: t.ref, changes } as Prisma.InputJsonValue,
    });
    if (changes.status && (t.status !== "RESOLVED" && t.status !== "CLOSED") && (data.status === "RESOLVED" || data.status === "CLOSED")) {
      await createUserNotification({
        userId: t.userId,
        type: "SUPPORT_UPDATE",
        title: `Your request ${t.ref} was ${data.status === "RESOLVED" ? "resolved" : "closed"}`,
        body: "Reply to it if you still need help.",
        actionUrl: `/support/${t.id}`,
      });
    }
  }
  // Handing a ticket back takes it out of this team's queue: return it as
  // it now stands, flagged, so the screen goes back to the list.
  try {
    return { ...(await getTicketAdmin(admin, t.id)), leftQueue: false };
  } catch (err) {
    if (!(err instanceof SupportError) || err.status !== 404) throw err;
    return { ...(await getTicketAdmin({ isSuperAdmin: true, permissions: [] }, t.id)), leftQueue: true };
  }
}

export async function supportQueueCounts(admin: AdminAccess & { id: string }): Promise<{ open: number; mine: number }> {
  const scope = ticketScope(admin);
  if (!scope) return { open: 0, mine: 0 };
  const [open, mine] = await Promise.all([
    prisma.supportTicket.count({ where: { AND: [scope, { status: "OPEN" }] } }),
    prisma.supportTicket.count({ where: { AND: [scope, { status: "OPEN", assignedToId: admin.id }] } }),
  ]);
  return { open, mine };
}

export async function supportForExport(userId: string) {
  const tickets = await prisma.supportTicket.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: {
      ref: true, kind: true, category: true, subject: true, status: true, targetType: true, targetId: true, createdAt: true,
      messages: { where: { internal: false }, orderBy: { createdAt: "asc" }, select: { authorType: true, authorName: true, body: true, createdAt: true } },
    },
  });
  return tickets;
}
