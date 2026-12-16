/**
 * Completed rescue activities (PDF 3.1 "track completed rescue
 * activities"): how many requests were resolved, and how many members
 * helped finish them, kept apart from the ones closed without being
 * resolved (withdrawn by the author, or closed by a moderator).
 *
 * "Completed" is RESOLVED only, the same as the admin queue's
 * "Completed" filter (aid-admin.ts); "Resolved or closed" is both.
 */

import type { CavalrySection, Prisma } from "@prisma/client";
import { prisma } from "./db";

export interface AidCompletedStats {
  /** Resolved, all time. */
  completed: number;
  /** Resolved since the first of this month (UTC). */
  completedThisMonth: number;
  /** Different members whose offer was accepted on a request that was then resolved, all time. */
  helpers: number;
  /** The same, for requests resolved this month. */
  helpersThisMonth: number;
  /** Closed without being resolved, all time. */
  closed: number;
}

/** The first moment of the current month, UTC. */
export function startOfMonthUtc(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

async function distinctHelpers(where: Prisma.AidRequestWhereInput): Promise<number> {
  const rows = await prisma.aidVolunteer.groupBy({
    by: ["userId"],
    where: { status: "ACCEPTED", request: where },
  });
  return rows.length;
}

export async function aidCompletedStats(sections: CavalrySection[]): Promise<AidCompletedStats> {
  if (!sections.length) return { completed: 0, completedThisMonth: 0, helpers: 0, helpersThisMonth: 0, closed: 0 };
  const section = { in: sections };
  const month = startOfMonthUtc();
  const resolved: Prisma.AidRequestWhereInput = { section, status: "RESOLVED" };
  const resolvedThisMonth: Prisma.AidRequestWhereInput = { ...resolved, resolvedAt: { gte: month } };
  const [completed, completedThisMonth, helpers, helpersThisMonth, closed] = await Promise.all([
    prisma.aidRequest.count({ where: resolved }),
    prisma.aidRequest.count({ where: resolvedThisMonth }),
    distinctHelpers(resolved),
    distinctHelpers(resolvedThisMonth),
    prisma.aidRequest.count({ where: { section, status: "CLOSED" } }),
  ]);
  return { completed, completedThisMonth, helpers, helpersThisMonth, closed };
}
