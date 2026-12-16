/**
 * Cavalry part 2, admin side: the queue of help requests and incident
 * reports, their reports, and taking things down.
 *
 * Each section has its own permission: Rescue Admins (rescue.manage)
 * see Rescue requests, First Responders Admins (responders.manage)
 * see incidents, Super Admins see both. An admin never sees, or acts
 * on, a section their roles don't cover.
 */

import type { AidStatus, CavalrySection, Prisma, ReportStatus } from "@prisma/client";
import { prisma } from "./db";
import { allows, type AdminAccess } from "./admin-permissions";
import { logAdminAction } from "./admin-action-log";
import { createUserNotification } from "./notifications";
import { AidError, SECTION_PERMISSION, ACTIVE_STATUSES } from "./aid-requests";
import { aidCompletedStats } from "./aid-stats";

type Admin = AdminAccess & { id: string; displayName: string };

export function manageableSections(admin: AdminAccess): CavalrySection[] {
  return (["RESCUE", "FIRST_RESPONDERS"] as const).filter((s) => allows(admin, SECTION_PERMISSION[s]));
}

export const AID_ADMIN_FILTERS = ["PENDING", "REPORTED", "ACTIVE", "COMPLETED", "DONE", "REMOVED", "ALL"] as const;
export type AidAdminFilter = (typeof AID_ADMIN_FILTERS)[number];

export function isAidAdminFilter(v: unknown): v is AidAdminFilter {
  return typeof v === "string" && (AID_ADMIN_FILTERS as readonly string[]).includes(v);
}

export interface AidAdminListItem {
  id: string;
  section: CavalrySection;
  kind: string;
  title: string;
  excerpt: string;
  urgency: string;
  status: AidStatus;
  heldReason: string | null;
  author: { id: string | null; name: string };
  country: { name: string; code: string; emojiFlag: string | null } | null;
  city: string | null;
  volunteerCount: number;
  updateCount: number;
  openReports: number;
  createdAt: string;
}

function filterWhere(f: AidAdminFilter): Prisma.AidRequestWhereInput {
  switch (f) {
    case "PENDING":
      return { status: "PENDING" };
    case "REPORTED":
      return { reports: { some: { status: "OPEN" } } };
    case "ACTIVE":
      return { status: { in: ACTIVE_STATUSES } };
    // PDF 3.1 "track completed rescue activities": resolved only, kept
    // apart from those closed without being resolved.
    case "COMPLETED":
      return { status: "RESOLVED" };
    case "DONE":
      return { status: { in: ["RESOLVED", "CLOSED"] } };
    case "REMOVED":
      return { status: "REMOVED" };
    default:
      return {};
  }
}

export async function listAidAdmin(
  admin: AdminAccess,
  q: { filter?: unknown; section?: unknown; q?: unknown; page?: number; perPage?: number },
) {
  const allowed = manageableSections(admin);
  const sections = typeof q.section === "string" && (allowed as string[]).includes(q.section)
    ? [q.section as CavalrySection]
    : allowed;
  const filter: AidAdminFilter = isAidAdminFilter(q.filter) ? q.filter : "PENDING";
  const text = typeof q.q === "string" ? q.q.trim().slice(0, 100) : "";
  const base: Prisma.AidRequestWhereInput = {
    section: { in: sections },
    ...(text
      ? { OR: [{ title: { contains: text } }, { body: { contains: text } }, { authorNameSnapshot: { contains: text } }, { city: { contains: text } }] }
      : {}),
  };
  const perPage = Math.min(100, Math.max(1, q.perPage ?? 25));
  const page = Math.max(1, q.page ?? 1);
  const where = { ...base, ...filterWhere(filter) };

  const [rows, total, counts, completed] = await Promise.all([
    sections.length
      ? prisma.aidRequest.findMany({
          where,
          orderBy: filter === "PENDING" ? { createdAt: "asc" } : { createdAt: "desc" },
          skip: (page - 1) * perPage,
          take: perPage,
          select: {
            id: true, section: true, kind: true, title: true, body: true, urgency: true, status: true, heldReason: true,
            authorId: true, authorNameSnapshot: true, countryId: true, city: true, volunteerCount: true,
            updateCount: true, createdAt: true,
            _count: { select: { reports: { where: { status: "OPEN" } } } },
          },
        })
      : Promise.resolve([]),
    sections.length ? prisma.aidRequest.count({ where }) : Promise.resolve(0),
    Promise.all(
      AID_ADMIN_FILTERS.map(async (f) => [f, sections.length ? await prisma.aidRequest.count({ where: { ...base, ...filterWhere(f) } }) : 0] as const),
    ),
    // Completed activities in the sections shown (not narrowed by the search box).
    aidCompletedStats(sections),
  ]);
  const countryIds = [...new Set(rows.map((r) => r.countryId).filter((v): v is string => !!v))];
  const countries = countryIds.length
    ? await prisma.country.findMany({ where: { id: { in: countryIds } }, select: { id: true, name: true, code: true, emojiFlag: true } })
    : [];
  const cById = new Map(countries.map((c) => [c.id, { name: c.name, code: c.code, emojiFlag: c.emojiFlag }]));
  const countryOf = (id: string | null) => (id ? (cById.get(id) ?? null) : null);

  return {
    sections: allowed,
    filter,
    counts: Object.fromEntries(counts) as Record<AidAdminFilter, number>,
    completed,
    total,
    page,
    perPage,
    items: rows.map(
      (r): AidAdminListItem => ({
        id: r.id,
        section: r.section,
        kind: r.kind,
        title: r.title,
        excerpt: r.body.length > 200 ? `${r.body.slice(0, 199)}…` : r.body,
        urgency: r.urgency,
        status: r.status,
        heldReason: r.heldReason,
        author: { id: r.authorId, name: r.authorNameSnapshot },
        country: countryOf(r.countryId),
        city: r.city,
        volunteerCount: r.volunteerCount,
        updateCount: r.updateCount,
        openReports: r._count.reports,
        createdAt: r.createdAt.toISOString(),
      }),
    ),
  };
}

/** For the dashboard and the sidebar badge: held plus reported, in the admin's sections. */
export async function aidAttentionCounts(admin: AdminAccess): Promise<{ pending: number; reported: number }> {
  const sections = manageableSections(admin);
  if (!sections.length) return { pending: 0, reported: 0 };
  const [pending, reported] = await Promise.all([
    prisma.aidRequest.count({ where: { section: { in: sections }, status: "PENDING" } }),
    prisma.aidRequest.count({ where: { section: { in: sections }, reports: { some: { status: "OPEN" } } } }),
  ]);
  return { pending, reported };
}

async function loadFor(admin: AdminAccess, id: string) {
  const r = await prisma.aidRequest.findUnique({ where: { id } });
  if (!r || !manageableSections(admin).includes(r.section)) throw new AidError("That request isn't there.", 404);
  return r;
}

export type AidDecision = "approve" | "remove" | "restore" | "resolve" | "close" | "reopen";

export function allowedAidDecisions(status: AidStatus): AidDecision[] {
  switch (status) {
    case "PENDING":
      return ["approve", "remove"];
    case "OPEN":
    case "IN_PROGRESS":
      return ["resolve", "close", "remove"];
    case "RESOLVED":
    case "CLOSED":
      return ["reopen", "remove"];
    case "REMOVED":
      return ["restore"];
  }
}

export async function getAidAdmin(admin: AdminAccess, id: string) {
  const r = await loadFor(admin, id);
  const [updates, volunteers, reports, logs, country, stream] = await Promise.all([
    prisma.aidUpdate.findMany({ where: { requestId: id }, orderBy: { createdAt: "asc" }, take: 500 }),
    prisma.aidVolunteer.findMany({ where: { requestId: id }, orderBy: { createdAt: "asc" }, take: 500 }),
    prisma.aidReport.findMany({ where: { requestId: id }, orderBy: { createdAt: "desc" }, take: 200 }),
    prisma.adminActionLog.findMany({
      where: { meta: { path: "$.aidRequestId", equals: id } },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { id: true, action: true, reason: true, meta: true, createdAt: true, admin: { select: { displayName: true } } },
    }),
    r.countryId ? prisma.country.findUnique({ where: { id: r.countryId }, select: { name: true, code: true, emojiFlag: true } }) : null,
    r.liveStreamId ? prisma.liveStream.findUnique({ where: { id: r.liveStreamId }, select: { slug: true, title: true, status: true } }) : null,
  ]);
  const reporterIds = [...new Set(reports.map((x) => x.reporterId).filter((v): v is string => !!v))];
  const reporters = reporterIds.length
    ? await prisma.user.findMany({ where: { id: { in: reporterIds } }, select: { id: true, displayName: true } })
    : [];
  const nameOf = new Map(reporters.map((u) => [u.id, u.displayName]));

  return {
    item: {
      id: r.id,
      section: r.section,
      kind: r.kind,
      title: r.title,
      body: r.body,
      urgency: r.urgency,
      status: r.status,
      heldReason: r.heldReason,
      sensitive: r.sensitive,
      sensitiveLocked: r.sensitiveLocked,
      author: { id: r.authorId, name: r.authorNameSnapshot },
      country,
      city: r.city,
      lat: r.lat,
      lng: r.lng,
      photoUrl: r.photoUrl,
      photoConsent: r.photoConsent,
      volunteersNeeded: r.volunteersNeeded,
      volunteerCount: r.volunteerCount,
      updateCount: r.updateCount,
      liveStream: stream,
      removedAt: r.removedAt?.toISOString() ?? null,
      removedReason: r.removedReason,
      resolvedAt: r.resolvedAt?.toISOString() ?? null,
      closedAt: r.closedAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    },
    updates: updates.map((u) => ({
      id: u.id,
      authorId: u.authorId,
      authorName: u.authorNameSnapshot,
      authorRole: u.authorRole,
      body: u.body,
      statusChange: u.statusChange,
      removed: !!u.removedAt,
      createdAt: u.createdAt.toISOString(),
    })),
    volunteers: volunteers.map((v) => ({
      id: v.id,
      userId: v.userId,
      name: v.userNameSnapshot,
      status: v.status,
      message: v.message,
      createdAt: v.createdAt.toISOString(),
    })),
    reports: reports.map((x) => ({
      id: x.id,
      reason: x.reason,
      notes: x.notes,
      status: x.status,
      reporterName: x.reporterId ? (nameOf.get(x.reporterId) ?? "Member") : "Deleted member",
      resolution: x.resolution,
      resolvedAt: x.resolvedAt?.toISOString() ?? null,
      createdAt: x.createdAt.toISOString(),
    })),
    history: logs.map((l) => ({
      id: l.id,
      action: l.action,
      reason: l.reason,
      adminName: l.admin?.displayName ?? "Deleted admin",
      createdAt: l.createdAt.toISOString(),
    })),
    actions: allowedAidDecisions(r.status),
  };
}

function reasonOf(raw: unknown, min: number): string | null {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (s.length < min) return null;
  return s.slice(0, 1000);
}

async function closeOpenReports(requestId: string, adminId: string, status: ReportStatus, resolution: string) {
  await prisma.aidReport.updateMany({
    where: { requestId, status: "OPEN" },
    data: { status, openKey: null, resolvedById: adminId, resolvedAt: new Date(), resolution },
  });
}

export async function decideAid(admin: Admin, id: string, decision: unknown, rawReason: unknown) {
  const r = await loadFor(admin, id);
  if (typeof decision !== "string" || !(allowedAidDecisions(r.status) as string[]).includes(decision)) {
    throw new AidError("That action isn't available for this request.");
  }
  const reason = reasonOf(rawReason, decision === "remove" ? 5 : 0);
  if (decision === "remove" && !reason) throw new AidError("Say why it's being taken down (at least 5 characters).");
  const now = new Date();
  const meta = { aidRequestId: id, section: r.section, from: r.status } as const;
  let to: AidStatus;
  let notice: { title: string; body: string } | null = null;

  switch (decision as AidDecision) {
    case "approve":
      to = "OPEN";
      await prisma.aidRequest.update({ where: { id }, data: { status: to, heldReason: null } });
      await logAdminAction({ adminId: admin.id, action: "AID_REQUEST_APPROVED", targetUserId: r.authorId, meta: { ...meta, to } });
      notice = { title: "Your post is up", body: `"${r.title.slice(0, 80)}" was checked by a moderator and is now visible.` };
      break;
    case "remove":
      to = "REMOVED";
      await prisma.aidRequest.update({
        where: { id },
        data: { status: to, removedAt: now, removedReason: reason, removedById: admin.id },
      });
      await closeOpenReports(id, admin.id, "RESOLVED", "Taken down");
      await logAdminAction({ adminId: admin.id, action: "AID_REQUEST_REMOVED", targetUserId: r.authorId, reason, meta: { ...meta, to } });
      notice = { title: "Your post was taken down", body: `"${r.title.slice(0, 80)}": ${reason}` };
      break;
    case "restore":
      to = "OPEN";
      await prisma.aidRequest.update({
        where: { id },
        data: { status: to, removedAt: null, removedReason: null, removedById: null, heldReason: null },
      });
      await logAdminAction({ adminId: admin.id, action: "AID_REQUEST_RESTORED", targetUserId: r.authorId, reason, meta: { ...meta, to } });
      notice = { title: "Your post is back up", body: `"${r.title.slice(0, 80)}" was restored by a moderator.` };
      break;
    default: {
      to = decision === "resolve" ? "RESOLVED" : decision === "close" ? "CLOSED" : "OPEN";
      await prisma.$transaction([
        prisma.aidRequest.update({
          where: { id },
          data: {
            status: to,
            resolvedAt: to === "RESOLVED" ? now : to === "OPEN" ? null : r.resolvedAt,
            closedAt: to === "CLOSED" ? now : to === "OPEN" ? null : r.closedAt,
            updateCount: { increment: 1 },
          },
        }),
        prisma.aidUpdate.create({
          data: {
            requestId: id,
            authorId: null,
            authorNameSnapshot: "World We Care team",
            authorRole: "ADMIN",
            body: reason ?? "",
            statusChange: to,
          },
        }),
      ]);
      await logAdminAction({ adminId: admin.id, action: "AID_REQUEST_STATUS_CHANGED", targetUserId: r.authorId, reason, meta: { ...meta, to } });
      notice = {
        title: to === "RESOLVED" ? "Your post was marked resolved" : to === "CLOSED" ? "Your post was closed" : "Your post was reopened",
        body: `"${r.title.slice(0, 80)}"${reason ? `: ${reason}` : ""}`,
      };
    }
  }
  if (notice && r.authorId) {
    await createUserNotification({
      userId: r.authorId,
      type: "AID_UPDATE",
      title: notice.title,
      body: notice.body,
      actionUrl: to === "REMOVED" ? null : `/cavalry/requests/${id}`,
      email: { label: to === "REMOVED" ? "See your notifications" : "See your request" },
    });
  }
  return getAidAdmin(admin, id);
}

export async function moderateAidUpdate(admin: Admin, updateId: string, action: unknown, rawReason: unknown) {
  const u = await prisma.aidUpdate.findUnique({ where: { id: updateId }, select: { id: true, requestId: true, removedAt: true, authorId: true } });
  if (!u) throw new AidError("That update isn't there.", 404);
  await loadFor(admin, u.requestId);
  if (action !== "remove" && action !== "restore") throw new AidError("Remove or restore.");
  const remove = action === "remove";
  if (remove === !!u.removedAt) return getAidAdmin(admin, u.requestId);
  await prisma.$transaction([
    prisma.aidUpdate.update({
      where: { id: u.id },
      data: remove ? { removedAt: new Date(), removedById: admin.id } : { removedAt: null, removedById: null },
    }),
    prisma.aidRequest.update({ where: { id: u.requestId }, data: { updateCount: { increment: remove ? -1 : 1 } } }),
  ]);
  if (remove) {
    await logAdminAction({
      adminId: admin.id,
      action: "AID_UPDATE_REMOVED",
      targetUserId: u.authorId,
      reason: reasonOf(rawReason, 0),
      meta: { aidRequestId: u.requestId, updateId: u.id },
    });
  }
  return getAidAdmin(admin, u.requestId);
}

export async function listAidReports(admin: AdminAccess, q: { status?: unknown; page?: number; perPage?: number }) {
  const sections = manageableSections(admin);
  const status: ReportStatus | "ALL" = q.status === "RESOLVED" || q.status === "DISMISSED" || q.status === "ALL" ? q.status : "OPEN";
  const perPage = Math.min(100, Math.max(1, q.perPage ?? 25));
  const page = Math.max(1, q.page ?? 1);
  const where: Prisma.AidReportWhereInput = {
    request: { section: { in: sections } },
    ...(status === "ALL" ? {} : { status }),
  };
  const [rows, total] = await Promise.all([
    sections.length
      ? prisma.aidReport.findMany({
          where,
          orderBy: { createdAt: status === "OPEN" ? "asc" : "desc" },
          skip: (page - 1) * perPage,
          take: perPage,
          include: { request: { select: { id: true, title: true, section: true, status: true, authorNameSnapshot: true } } },
        })
      : Promise.resolve([]),
    sections.length ? prisma.aidReport.count({ where }) : Promise.resolve(0),
  ]);
  const reporterIds = [...new Set(rows.map((x) => x.reporterId).filter((v): v is string => !!v))];
  const reporters = reporterIds.length
    ? await prisma.user.findMany({ where: { id: { in: reporterIds } }, select: { id: true, displayName: true } })
    : [];
  const nameOf = new Map(reporters.map((u) => [u.id, u.displayName]));
  return {
    status,
    total,
    page,
    perPage,
    items: rows.map((x) => ({
      id: x.id,
      reason: x.reason,
      notes: x.notes,
      status: x.status,
      reporterName: x.reporterId ? (nameOf.get(x.reporterId) ?? "Member") : "Deleted member",
      resolution: x.resolution,
      createdAt: x.createdAt.toISOString(),
      request: x.request,
    })),
  };
}

/** Resolve (optionally taking the request down) or dismiss one report. */
export async function closeAidReport(admin: Admin, reportId: string, action: unknown, rawReason: unknown) {
  const rep = await prisma.aidReport.findUnique({ where: { id: reportId }, select: { id: true, requestId: true, status: true } });
  if (!rep) throw new AidError("That report isn't there.", 404);
  const r = await loadFor(admin, rep.requestId);
  if (action !== "resolve" && action !== "dismiss" && action !== "takeDown") throw new AidError("Resolve, dismiss or take down.");
  if (rep.status !== "OPEN") throw new AidError("That report is already closed.");
  const reason = reasonOf(rawReason, 0);
  if (action === "takeDown") {
    if (r.status === "REMOVED") throw new AidError("It's already taken down.");
    await decideAid(admin, r.id, "remove", rawReason);
  } else {
    await prisma.aidReport.update({
      where: { id: rep.id },
      data: {
        status: action === "resolve" ? "RESOLVED" : "DISMISSED",
        openKey: null,
        resolvedById: admin.id,
        resolvedAt: new Date(),
        resolution: reason ?? (action === "resolve" ? "Resolved" : "Dismissed"),
      },
    });
  }
  await logAdminAction({
    adminId: admin.id,
    action: "AID_REPORT_CLOSED",
    reason,
    meta: { aidRequestId: r.id, reportId: rep.id, action },
  });
  return getAidAdmin(admin, r.id);
}
