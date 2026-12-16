/**
 * Platform statistics for any date range (requirement 7.1), shown on
 * /admin/statistics and exported as CSV.
 *
 * Each section is only worked out, and only returned, for admins whose
 * role covers that area: an Education Admin sees education numbers, not
 * money. A Super Admin sees everything.
 *
 * Counts are of things CREATED in the range (sign-ups, posts, requests…),
 * except where the label says otherwise ("resolved in the range").
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { allows, type AccessRule, type AdminAccess } from "./admin-permissions";
import { resolveRange } from "./finance-reports";
import { donationMoneyFilter, getPaymentSettings, isLiveMoney } from "./payments";

export interface StatRow {
  label: string;
  value: number;
  /** "money" values are in cents. */
  kind?: "count" | "money";
}

export interface StatSection {
  key: string;
  title: string;
  rows: StatRow[];
}

export interface PlatformStats {
  from: string;
  to: string;
  currency: string;
  sections: StatSection[];
}

const SECTIONS: Array<{ key: string; title: string; rule: AccessRule; build: (r: Range) => Promise<StatRow[]> }> = [
  {
    key: "members",
    title: "Members",
    rule: "members.view",
    build: async ({ range }) => {
      const [signups, banned, suspended, total] = await Promise.all([
        prisma.user.count({ where: { createdAt: range } }),
        prisma.user.count({ where: { bannedAt: range } }),
        prisma.user.count({ where: { suspendedUntil: { gt: new Date() } } }),
        prisma.user.count(),
      ]);
      return [
        { label: "New members", value: signups },
        { label: "Members banned", value: banned },
        { label: "Suspended right now", value: suspended },
        { label: "Members in total (today)", value: total },
      ];
    },
  },
  {
    key: "community",
    title: "Community",
    rule: "community.posts",
    build: async ({ range }) => {
      const [posts, removed, reports, openReports] = await Promise.all([
        prisma.post.count({ where: { createdAt: range, status: { not: "DRAFT" } } }),
        prisma.post.count({ where: { createdAt: range, status: "REMOVED" } }),
        prisma.postReport.count({ where: { createdAt: range } }),
        prisma.postReport.count({ where: { status: "OPEN" } }),
      ]);
      return [
        { label: "Posts", value: posts },
        { label: "Of those, removed", value: removed },
        { label: "Post reports", value: reports },
        { label: "Post reports open (today)", value: openReports },
      ];
    },
  },
  {
    key: "confessions",
    title: "Confession Wall",
    rule: "confessions.moderate",
    build: async ({ range }) => {
      const [all, removed, reports, blocked] = await Promise.all([
        prisma.confession.count({ where: { createdAt: range } }),
        prisma.confession.count({ where: { createdAt: range, status: { in: ["REMOVED", "REJECTED"] } } }),
        prisma.confessionReport.count({ where: { createdAt: range } }),
        prisma.user.count({ where: { confessionsBlockedAt: { not: null } } }),
      ]);
      return [
        { label: "Confessions", value: all },
        { label: "Of those, taken down or turned down", value: removed },
        { label: "Reports", value: reports },
        { label: "Members blocked from the wall (today)", value: blocked },
      ];
    },
  },
  {
    key: "rescue",
    title: "Rescue",
    rule: "rescue.manage",
    build: (r) => cavalryRows(r, "RESCUE"),
  },
  {
    key: "responders",
    title: "First Responders",
    rule: "responders.manage",
    build: (r) => cavalryRows(r, "FIRST_RESPONDERS"),
  },
  {
    key: "live",
    title: "Live streaming",
    rule: "live.moderate",
    build: async ({ range }) => {
      const [broadcasts, recorded, reports] = await Promise.all([
        prisma.liveStream.count({ where: { startedAt: range } }),
        prisma.liveStream.count({ where: { startedAt: range, recordingStartedAt: { not: null } } }),
        prisma.contentCommentReport.count({ where: { createdAt: range, kind: { in: ["LIVE_STREAM", "LIVE_COMMENT"] } } }),
      ]);
      return [
        { label: "Broadcasts started", value: broadcasts },
        { label: "Of those, recorded", value: recorded },
        { label: "Broadcast and live chat reports", value: reports },
      ];
    },
  },
  {
    key: "education",
    title: "Education",
    rule: "education.manage",
    build: async ({ range }) => {
      const [published, enrolments, classes, cancelled, attendance] = await Promise.all([
        prisma.course.count({ where: { publishedAt: range } }),
        prisma.courseEnrollment.count({ where: { enrolledAt: range } }),
        prisma.courseSession.count({ where: { startsAt: range, status: { not: "CANCELLED" } } }),
        prisma.courseSession.count({ where: { startsAt: range, status: "CANCELLED" } }),
        prisma.courseAttendance.count({ where: { joinedAt: range } }),
      ]);
      return [
        { label: "Courses published", value: published },
        { label: "New enrolments", value: enrolments },
        { label: "Classes held or scheduled", value: classes },
        { label: "Classes cancelled", value: cancelled },
        { label: "Class attendances", value: attendance },
      ];
    },
  },
  {
    key: "money",
    title: "Money",
    rule: ["finance.donations", "finance.payouts"],
    build: async ({ range, money }) => {
      const paid: Prisma.DonationWhereInput = { ...money, status: { in: ["SUCCEEDED", "REFUNDED", "DISPUTED"] }, succeededAt: range };
      const [donations, courseFees, refunds, payouts] = await Promise.all([
        prisma.donation.aggregate({ where: { ...paid, purpose: { not: "COURSE_FEE" } }, _count: { _all: true }, _sum: { grossCents: true } }),
        prisma.donation.aggregate({ where: { ...paid, purpose: "COURSE_FEE" }, _count: { _all: true }, _sum: { grossCents: true } }),
        prisma.donation.aggregate({ where: { ...money, refundedAt: range }, _count: { _all: true }, _sum: { refundedCents: true } }),
        prisma.payout.aggregate({ where: { status: "PAID", paidAt: range }, _count: { _all: true }, _sum: { amountCents: true } }),
      ]);
      return [
        { label: "Donations", value: donations._count._all },
        { label: "Donated", value: donations._sum.grossCents ?? 0, kind: "money" },
        { label: "Course payments", value: courseFees._count._all },
        { label: "Paid for courses", value: courseFees._sum.grossCents ?? 0, kind: "money" },
        { label: "Refunds", value: refunds._count._all },
        { label: "Refunded", value: refunds._sum.refundedCents ?? 0, kind: "money" },
        { label: "Payouts paid", value: payouts._count._all },
        { label: "Paid out", value: payouts._sum.amountCents ?? 0, kind: "money" },
      ];
    },
  },
  {
    key: "support",
    title: "Support",
    rule: "support.manage",
    build: async ({ range }) => {
      const [opened, complaints, appeals, resolved, open] = await Promise.all([
        prisma.supportTicket.count({ where: { createdAt: range } }),
        prisma.supportTicket.count({ where: { createdAt: range, kind: "COMPLAINT" } }),
        prisma.supportTicket.count({ where: { createdAt: range, kind: "APPEAL" } }),
        prisma.supportTicket.count({ where: { resolvedAt: range } }),
        prisma.supportTicket.count({ where: { status: { in: ["OPEN", "WAITING_MEMBER"] } } }),
      ]);
      return [
        { label: "Tickets opened", value: opened },
        { label: "Of those, complaints", value: complaints },
        { label: "Of those, appeals", value: appeals },
        { label: "Resolved in the range", value: resolved },
        { label: "Still open (today)", value: open },
      ];
    },
  },
];

interface Range {
  range: { gte: Date; lt: Date };
  money: Prisma.DonationWhereInput;
}

async function cavalryRows({ range }: Range, section: "RESCUE" | "FIRST_RESPONDERS"): Promise<StatRow[]> {
  const [all, urgent, resolved, open] = await Promise.all([
    prisma.aidRequest.count({ where: { section, createdAt: range } }),
    prisma.aidRequest.count({ where: { section, createdAt: range, urgency: { in: ["HIGH", "CRITICAL"] } } }),
    prisma.aidRequest.count({ where: { section, resolvedAt: range, status: "RESOLVED" } }),
    prisma.aidRequest.count({ where: { section, status: { in: ["OPEN", "IN_PROGRESS"] } } }),
  ]);
  const noun = section === "RESCUE" ? "Help requests" : "Incident reports";
  return [
    { label: noun, value: all },
    { label: "Of those, high or critical", value: urgent },
    { label: "Completed in the range", value: resolved },
    { label: "Still open (today)", value: open },
  ];
}

export async function platformStats(admin: AdminAccess, q: { from?: string | null; to?: string | null }): Promise<PlatformStats> {
  const { from, to, toExclusive } = resolveRange(q.from, q.to);
  const settings = await getPaymentSettings();
  const r: Range = { range: { gte: from, lt: toExclusive }, money: donationMoneyFilter(isLiveMoney(settings)) };
  const visible = SECTIONS.filter((s) => allows(admin, s.rule));
  const sections = await Promise.all(visible.map(async (s) => ({ key: s.key, title: s.title, rows: await s.build(r) })));
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10), currency: settings.currency.toUpperCase(), sections };
}

export function statsCsv(stats: PlatformStats): { filename: string; csv: string } {
  const cell = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = [["section", "metric", "value", "unit"].join(",")];
  for (const s of stats.sections) {
    for (const row of s.rows) {
      const value = row.kind === "money" ? (row.value / 100).toFixed(2) : String(row.value);
      lines.push([cell(s.title), cell(row.label), value, row.kind === "money" ? stats.currency : "count"].join(","));
    }
  }
  return { filename: `statistics_${stats.from}_${stats.to}.csv`, csv: lines.join("\r\n") + "\r\n" };
}
