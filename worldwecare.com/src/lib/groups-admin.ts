/**
 * Group moderation and group categories (Admin → Groups), for admins
 * with `community.groups`.
 *
 * Split from lib/groups.ts like the other *-admin files: public pages
 * import that one, only /admin routes import this one.
 *
 * WHAT EACH DECISION DOES:
 *  - approve  (waiting or rejected → live): the group can be found and
 *    joined, its chat room is made, and the creator is told.
 *  - reject   (waiting → rejected): needs a reason, which the creator
 *    reads. They can see it on their group's page.
 *  - remove   (live → removed): needs a reason. Nobody can open the
 *    group any more, its chat becomes read-only (archived), and the
 *    creator and members are told. Nothing is deleted.
 *  - restore  (removed → live): the group and its chat are back as
 *    they were.
 * Every decision is written to the audit log.
 */

import type { GroupStatus, Prisma } from "@prisma/client";
import { prisma } from "./db";
import { slugify } from "./geography-admin";
import { logAdminAction } from "./admin-action-log";
import { createManyUserNotifications, createUserNotification } from "./notifications";
import { ensureGroupRoom } from "./groups";
import { cleanEmoji } from "./emoji";

export type GroupDecision = "approve" | "reject" | "remove" | "restore";

/** Shortest reason accepted where one is needed: enough to tell the creator something. */
export const MIN_REASON = 10;

/** Which decisions each status allows. */
export const ALLOWED: Record<GroupStatus, GroupDecision[]> = {
  PENDING: ["approve", "reject"],
  APPROVED: ["remove"],
  REJECTED: ["approve"],
  REMOVED: ["restore"],
};

const CATEGORY = { select: { id: true, name: true, emoji: true, color: true } } as const;

/* ── the queue ───────────────────────────────────────────────── */

const ROW_SELECT = {
  id: true,
  slug: true,
  name: true,
  tagline: true,
  coverUrl: true,
  status: true,
  memberCount: true,
  creatorUserId: true,
  creatorNameSnapshot: true,
  rejectionReason: true,
  reviewedAt: true,
  createdAt: true,
  category: CATEGORY,
} as const;

export async function listAdminGroups(filters: { status?: GroupStatus | "ALL"; q?: string } = {}) {
  const status = filters.status && filters.status !== "ALL" ? filters.status : undefined;
  const q = filters.q?.trim().slice(0, 100);
  const where: Prisma.GroupWhereInput = {
    ...(status ? { status } : {}),
    // MySQL's default collation already makes `contains` case-insensitive.
    ...(q ? { OR: [{ name: { contains: q } }, { tagline: { contains: q } }, { creatorNameSnapshot: { contains: q } }] } : {}),
  };
  const [rows, counts] = await Promise.all([
    prisma.group.findMany({
      where,
      // The waiting ones oldest first: whoever has waited longest is next.
      orderBy: status === "PENDING" ? [{ createdAt: "asc" }] : [{ createdAt: "desc" }],
      take: 200,
      select: ROW_SELECT,
    }),
    prisma.group.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  return {
    groups: rows.map((g) => ({ ...g, reviewedAt: g.reviewedAt?.toISOString() ?? null, createdAt: g.createdAt.toISOString() })),
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) as Partial<Record<GroupStatus, number>>,
  };
}

export type AdminGroupRow = Awaited<ReturnType<typeof listAdminGroups>>["groups"][number];

/** Everything a reviewer needs to decide, fetched when a row is opened. */
export async function getAdminGroup(id: string) {
  const g = await prisma.group.findUnique({
    where: { id },
    select: {
      ...ROW_SELECT,
      about: true,
      coverUrl: true,
      countryId: true,
      reviewedById: true,
      creatorUserId: true,
      _count: { select: { petitions: true, missions: true, removedMembers: true } },
      members: {
        where: { role: { in: ["OWNER", "MODERATOR"] } },
        select: { role: true, user: { select: { id: true, displayName: true } } },
      },
    },
  });
  if (!g) return null;
  const [country, creatorGroups, reviewer, backed] = await Promise.all([
    g.countryId ? prisma.country.findUnique({ where: { id: g.countryId }, select: { name: true, emojiFlag: true } }) : null,
    // Other groups by the same person: a run of them is worth noticing.
    g.creatorUserId ? prisma.group.count({ where: { creatorUserId: g.creatorUserId, NOT: { id } } }) : 0,
    g.reviewedById ? prisma.adminUser.findUnique({ where: { id: g.reviewedById }, select: { displayName: true } }).catch(() => null) : null,
    prisma.groupPetition.count({ where: { groupId: id, removedAt: null, endorsedAt: { not: null } } }),
  ]);
  return {
    /** The same row the queue shows, so the group can be opened on its own (from a link or a notification). */
    row: {
      id: g.id,
      slug: g.slug,
      name: g.name,
      tagline: g.tagline,
      coverUrl: g.coverUrl,
      status: g.status,
      memberCount: g.memberCount,
      creatorUserId: g.creatorUserId,
      creatorNameSnapshot: g.creatorNameSnapshot,
      rejectionReason: g.rejectionReason,
      reviewedAt: g.reviewedAt?.toISOString() ?? null,
      createdAt: g.createdAt.toISOString(),
      category: g.category,
    },
    about: g.about,
    coverUrl: g.coverUrl,
    country,
    petitions: g._count.petitions,
    backedPetitions: backed,
    missions: g._count.missions,
    removedMembers: g._count.removedMembers,
    otherGroupsByCreator: creatorGroups,
    reviewedBy: reviewer?.displayName ?? null,
    team: g.members.map((m) => ({ role: m.role, id: m.user.id, name: m.user.displayName })),
  };
}

export type AdminGroupDetail = NonNullable<Awaited<ReturnType<typeof getAdminGroup>>>;

/* ── decisions ───────────────────────────────────────────────── */

export class GroupReviewError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export async function reviewGroup(
  id: string,
  admin: { id: string },
  action: GroupDecision,
  opts: { reason?: string | null; categoryId?: string | null } = {},
): Promise<{ status: GroupStatus }> {
  const g = await prisma.group.findUnique({
    where: { id },
    select: { id: true, slug: true, name: true, status: true, categoryId: true, creatorUserId: true },
  });
  if (!g) throw new GroupReviewError("That group isn't there any more.", 404);
  if (!ALLOWED[g.status].includes(action)) {
    throw new GroupReviewError("Someone else has already decided on this group. Refresh to see where it is now.", 409);
  }

  const reason = (opts.reason ?? "").trim().slice(0, 2000);
  if ((action === "reject" || action === "remove") && reason.length < MIN_REASON) {
    throw new GroupReviewError(`Write a reason of at least ${MIN_REASON} characters. The creator reads it.`);
  }

  // A different category can be picked on approval, like campaigns.
  let categoryId = g.categoryId;
  if (action === "approve" && opts.categoryId && opts.categoryId !== g.categoryId) {
    const ok = await prisma.groupCategory.findFirst({ where: { id: opts.categoryId, isActive: true }, select: { id: true } });
    if (!ok) throw new GroupReviewError("That category isn't available any more. Pick another.");
    categoryId = ok.id;
  }
  if (action === "approve" && !categoryId) throw new GroupReviewError("Pick a category before approving, so members can find it.");

  const now = new Date();
  const meta = { groupId: g.id, slug: g.slug, name: g.name, from: g.status };
  const title = g.name.slice(0, 60);

  switch (action) {
    case "approve":
    case "restore": {
      // Only from the status we read, so two admins can't both act on it.
      const done = await prisma.group.updateMany({
        where: { id, status: g.status },
        data: { status: "APPROVED", categoryId, rejectionReason: null, reviewedAt: now, reviewedById: admin.id },
      });
      if (!done.count) throw new GroupReviewError("Someone else has already decided on this group. Refresh to see where it is now.", 409);
      // The chat comes back (restore) or is made (approve).
      await prisma.chatRoom.updateMany({ where: { groupId: id, status: "ARCHIVED" }, data: { status: "ACTIVE" } });
      await ensureGroupRoom(id).catch((err) => console.warn("[groups-admin] room:", err));
      await logAdminAction({
        adminId: admin.id,
        action: action === "approve" ? "GROUP_APPROVED" : "GROUP_RESTORED",
        targetUserId: g.creatorUserId,
        meta: { ...meta, to: "APPROVED", categoryId },
      });
      if (g.creatorUserId) {
        await createUserNotification({
          userId: g.creatorUserId,
          type: "GROUP_UPDATE",
          title: action === "approve" ? `"${title}" is live` : `"${title}" is back`,
          body:
            action === "approve"
              ? "Members can find it and join now. Invite the people you made it for."
              : "Our team has restored your group. Its members and chat are as they were.",
          actionUrl: `/groups/${g.slug}`,
        });
      }
      break;
    }
    case "reject": {
      const done = await prisma.group.updateMany({
        where: { id, status: g.status },
        data: { status: "REJECTED", rejectionReason: reason, reviewedAt: now, reviewedById: admin.id },
      });
      if (!done.count) throw new GroupReviewError("Someone else has already decided on this group. Refresh to see where it is now.", 409);
      await logAdminAction({ adminId: admin.id, action: "GROUP_REJECTED", targetUserId: g.creatorUserId, reason, meta: { ...meta, to: "REJECTED" } });
      if (g.creatorUserId) {
        await createUserNotification({
          userId: g.creatorUserId,
          type: "GROUP_UPDATE",
          title: `"${title}" wasn't approved`,
          body: reason,
          actionUrl: `/groups/${g.slug}`,
        });
      }
      break;
    }
    case "remove": {
      const done = await prisma.group.updateMany({
        where: { id, status: g.status },
        data: { status: "REMOVED", rejectionReason: reason, reviewedAt: now, reviewedById: admin.id },
      });
      if (!done.count) throw new GroupReviewError("Someone else has already decided on this group. Refresh to see where it is now.", 409);
      // Read-only, not deleted: restoring brings the conversation back.
      await prisma.chatRoom.updateMany({ where: { groupId: id }, data: { status: "ARCHIVED" } });
      await logAdminAction({ adminId: admin.id, action: "GROUP_REMOVED", targetUserId: g.creatorUserId, reason, meta: { ...meta, to: "REMOVED" } });
      if (g.creatorUserId) {
        await createUserNotification({
          userId: g.creatorUserId,
          type: "GROUP_UPDATE",
          title: `"${title}" was taken down`,
          body: reason,
          actionUrl: "/groups",
        });
      }
      const members = await prisma.groupMember.findMany({ where: { groupId: id, NOT: { userId: g.creatorUserId ?? "" } }, select: { userId: true } });
      await createManyUserNotifications(
        members.map((m) => m.userId),
        { type: "GROUP_UPDATE", title: `"${title}" is no longer available`, body: "It was taken down by our team.", actionUrl: "/groups" },
      );
      break;
    }
  }
  return { status: action === "reject" ? "REJECTED" : action === "remove" ? "REMOVED" : "APPROVED" };
}

/* ── categories ──────────────────────────────────────────────── */

export interface AdminGroupCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  emoji: string | null;
  color: string | null;
  sortOrder: number;
  isActive: boolean;
  /** Live groups in it. */
  liveGroups: number;
  /** Every group filed under it, any status. */
  totalGroups: number;
}

async function uniqueCategorySlug(base: string, excludeId?: string): Promise<string> {
  const root = slugify(base) || "category";
  let candidate = root;
  for (let n = 2; ; n++) {
    const clash = await prisma.groupCategory.findFirst({
      where: { slug: candidate, ...(excludeId ? { NOT: { id: excludeId } } : {}) },
      select: { id: true },
    });
    if (!clash) return candidate;
    candidate = `${root}-${n}`;
  }
}

function cleanColor(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  return /^#[0-9a-fA-F]{3}$|^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : null;
}

function cleanName(v: unknown): string {
  const name = typeof v === "string" ? v.trim() : "";
  if (!name) throw new Error("Name is required.");
  if (name.length > 80) throw new Error("Keep the name under 80 characters.");
  return name;
}

function cleanDescription(v: unknown): string | null {
  return typeof v === "string" ? v.trim().slice(0, 300) || null : null;
}

export async function listAdminGroupCategories(): Promise<AdminGroupCategory[]> {
  const [cats, live] = await Promise.all([
    prisma.groupCategory.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { _count: { select: { groups: true } } },
    }),
    prisma.group.groupBy({ by: ["categoryId"], where: { status: "APPROVED", categoryId: { not: null } }, _count: { _all: true } }),
  ]);
  const liveBy = new Map(live.map((r) => [r.categoryId as string, r._count._all]));
  return cats.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    description: c.description,
    emoji: c.emoji,
    color: c.color,
    sortOrder: c.sortOrder,
    isActive: c.isActive,
    liveGroups: liveBy.get(c.id) ?? 0,
    totalGroups: c._count.groups,
  }));
}

/** Active categories, for the picker on the review queue. */
export async function selectableGroupCategories() {
  return prisma.groupCategory.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, emoji: true },
  });
}

export interface GroupCategoryInput {
  name?: unknown;
  description?: unknown;
  emoji?: unknown;
  color?: unknown;
  sortOrder?: unknown;
  isActive?: unknown;
}

export async function createGroupCategory(input: GroupCategoryInput) {
  const name = cleanName(input.name);
  return prisma.groupCategory.create({
    data: {
      name,
      slug: await uniqueCategorySlug(name),
      description: cleanDescription(input.description),
      emoji: cleanEmoji(input.emoji),
      color: cleanColor(input.color),
      sortOrder: typeof input.sortOrder === "number" ? Math.trunc(input.sortOrder) : 0,
      isActive: typeof input.isActive === "boolean" ? input.isActive : true,
    },
  });
}

export async function updateGroupCategory(id: string, input: GroupCategoryInput) {
  const data: Prisma.GroupCategoryUpdateInput = {};
  if (input.name !== undefined) {
    const name = cleanName(input.name);
    const current = await prisma.groupCategory.findUnique({ where: { id }, select: { name: true } });
    if (!current) throw new Error("That category isn't there any more.");
    data.name = name;
    if (current.name !== name) data.slug = await uniqueCategorySlug(name, id);
  }
  if (input.description !== undefined) data.description = cleanDescription(input.description);
  if (input.emoji !== undefined) data.emoji = cleanEmoji(input.emoji);
  if (input.color !== undefined) data.color = cleanColor(input.color);
  if (typeof input.sortOrder === "number") data.sortOrder = Math.trunc(input.sortOrder);
  if (typeof input.isActive === "boolean") data.isActive = input.isActive;
  return prisma.groupCategory.update({ where: { id }, data });
}

/** Refused while any group uses it: retire it instead. */
export async function deleteGroupCategory(id: string) {
  const used = await prisma.group.count({ where: { categoryId: id } });
  if (used > 0) throw new Error(`${used} group${used === 1 ? "" : "s"} still use this category. Retire it instead.`);
  await prisma.groupCategory.delete({ where: { id } });
}
