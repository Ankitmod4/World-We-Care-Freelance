/**
 * The admin audit log viewer (requirement 7.1, "Review audit logs").
 * Super Admins and anyone with system.audit. Read-only: nothing here
 * writes or deletes entries.
 */
import { AdminAction, type Prisma } from "@prisma/client";
import { prisma } from "./db";

export const AUDIT_ACTIONS = Object.values(AdminAction);

export interface AuditQuery {
  adminId?: string;
  action?: string;
  /** Only actions taken on this member. */
  targetUserId?: string;
  /** Searches the reason and the member's name or email. */
  q?: string;
  /** ISO date or date-time, inclusive. */
  from?: string;
  /** ISO date or date-time; a bare date means the whole of that day. */
  to?: string;
  page: number;
  perPage: number;
}

function parseDate(v: string | undefined, endOfDay: boolean): Date | undefined {
  if (!v) return undefined;
  const bareDate = /^\d{4}-\d{2}-\d{2}$/.test(v);
  const d = new Date(bareDate ? `${v}T00:00:00.000Z` : v);
  if (Number.isNaN(d.getTime())) return undefined;
  if (bareDate && endOfDay) d.setUTCDate(d.getUTCDate() + 1);
  return d;
}

export async function listAuditLog(q: AuditQuery) {
  const page = Math.max(1, q.page);
  const perPage = Math.min(100, Math.max(5, q.perPage));
  const where: Prisma.AdminActionLogWhereInput = {};
  if (q.adminId) where.adminId = q.adminId;
  if (q.action && (AUDIT_ACTIONS as string[]).includes(q.action)) where.action = q.action as AdminAction;
  if (q.targetUserId) where.targetUserId = q.targetUserId;
  const text = q.q?.trim().slice(0, 100);
  if (text) {
    where.OR = [
      { reason: { contains: text } },
      { targetUser: { is: { email: { contains: text } } } },
      { targetUser: { is: { displayName: { contains: text } } } },
    ];
  }
  const from = parseDate(q.from, false);
  const to = parseDate(q.to, true);
  if (from || to) where.createdAt = { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) };

  const [rows, total] = await Promise.all([
    prisma.adminActionLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
      include: {
        admin: { select: { id: true, displayName: true, email: true } },
        targetUser: { select: { id: true, displayName: true, email: true } },
      },
    }),
    prisma.adminActionLog.count({ where }),
  ]);

  return {
    items: rows.map((r) => ({
      id: r.id,
      action: r.action,
      createdAt: r.createdAt.toISOString(),
      reason: r.reason,
      admin: r.admin,
      targetUser: r.targetUser,
      meta: r.meta,
    })),
    total,
    page,
    perPage,
    totalPages: Math.max(1, Math.ceil(total / perPage)),
    actions: AUDIT_ACTIONS,
  };
}
