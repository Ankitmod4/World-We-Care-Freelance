/**
 * Admin-team management helpers.
 *
 * Guards baked in — the API layer stays thin because these functions
 * enforce the safety rules:
 *   • No one can delete or deactivate themselves.
 *   • The LAST active Super Admin (role OWNER) can't be demoted,
 *     deactivated, or deleted. There must always be at least one who
 *     can regain control.
 *
 * Access (requirement 7): an OWNER is the Super Admin. Anyone else can
 * do what their roles (AdminRoleAssignment) allow. The `role` column
 * still says ADMIN or MODERATOR for them, for older app builds; it no
 * longer grants anything by itself.
 *
 * Every mutation records an AdminActionLog entry (targetUserId is
 * null for admin-on-admin actions — meta.adminTargetId carries the
 * id instead). This keeps admin management auditable next to user
 * management.
 */

import type { AdminRole, AdminUser, Prisma } from "@prisma/client";
import { AdminAction } from "@prisma/client";
import { prisma } from "./db";
import { existingRoleIds } from "./admin-roles";
import { hashPassword } from "./password";
import { logAdminAction } from "./admin-action-log";

export interface AdminDto {
  id: string;
  email: string;
  displayName: string;
  role: AdminRole;
  isSuperAdmin: boolean;
  roles: { id: string; name: string }[];
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

type AdminRow = AdminUser & { teamRoles: { role: { id: string; name: string } }[] };

const withRoles = {
  teamRoles: {
    select: { role: { select: { id: true, name: true } } },
    orderBy: { role: { name: "asc" } },
  },
} as const satisfies Prisma.AdminUserInclude;

function toDto(a: AdminRow): AdminDto {
  return {
    id: a.id,
    email: a.email,
    displayName: a.displayName,
    role: a.role,
    isSuperAdmin: a.role === "OWNER",
    roles: a.teamRoles.map((t) => t.role),
    isActive: a.isActive,
    lastLoginAt: a.lastLoginAt?.toISOString() ?? null,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}

// ── Owner safety ──────────────────────────────────────────────────

/** How many ACTIVE owners exist right now, excluding a specific id
 *  (so we can ask "would this update leave us with zero owners?"). */
async function countActiveOwnersExcluding(exceptId?: string): Promise<number> {
  return prisma.adminUser.count({
    where: {
      role: "OWNER",
      isActive: true,
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
  });
}

/** Throws when the change would leave zero active owners. */
async function assertNotLastOwner(id: string, kind: string): Promise<void> {
  const remaining = await countActiveOwnersExcluding(id);
  if (remaining === 0) {
    throw new Error(
      `Can't ${kind} the last active Super Admin. Make someone else a Super Admin first.`,
    );
  }
}

// ── List / read ───────────────────────────────────────────────────

const MAX_PER_PAGE = 100;
export type StatusFilter = "all" | "active" | "inactive";
export type RoleFilter = "all" | AdminRole;

export interface ListOptions {
  q?: string;
  status?: StatusFilter;
  role?: RoleFilter;
  roleId?: string;
  page: number;
  perPage: number;
}

export async function listAdmins(opts: ListOptions): Promise<{
  items: AdminDto[];
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
}> {
  const q = (opts.q ?? "").trim();
  const status = opts.status ?? "all";
  const role = opts.role ?? "all";
  const page = Math.max(1, opts.page);
  const perPage = Math.min(MAX_PER_PAGE, Math.max(5, opts.perPage));

  const where: Prisma.AdminUserWhereInput = {};
  if (q) {
    where.OR = [
      { email: { contains: q } },
      { displayName: { contains: q } },
    ];
  }
  if (status === "active") where.isActive = true;
  else if (status === "inactive") where.isActive = false;
  if (role !== "all") where.role = role;
  if (opts.roleId) where.teamRoles = { some: { roleId: opts.roleId } };

  const [rows, total] = await Promise.all([
    prisma.adminUser.findMany({
      where,
      orderBy: [
        // Owners first (highest privilege), then Admins, then Moderators.
        // Inside each role, alphabetical.
        { role: "asc" },
        { displayName: "asc" },
      ],
      skip: (page - 1) * perPage,
      take: perPage,
      include: withRoles,
    }),
    prisma.adminUser.count({ where }),
  ]);

  return {
    items: rows.map(toDto),
    total,
    page,
    perPage,
    totalPages: Math.max(1, Math.ceil(total / perPage)),
  };
}

export async function getAdmin(id: string): Promise<AdminDto | null> {
  const row = await prisma.adminUser.findUnique({ where: { id }, include: withRoles });
  return row ? toDto(row) : null;
}

// ── Access (Super Admin switch + roles) ──────────────────────────

export interface AccessInput {
  superAdmin?: unknown;
  roleIds?: unknown;
  /** Older app builds send only this. */
  role?: unknown;
}

const LEGACY_ROLE: Record<string, string> = {
  ADMIN: "role_general_admin",
  MODERATOR: "role_general_moderator",
};

/**
 * Turn a request into `{ superAdmin, roleIds }`, each undefined when
 * the request doesn't touch it. A request from an older app build that
 * only sends `role` maps OWNER to Super Admin and ADMIN / MODERATOR to
 * the General Admin / General Moderator roles they used to mean.
 */
async function resolveAccess(
  input: AccessInput,
): Promise<{ superAdmin?: boolean; roleIds?: string[] }> {
  const out: { superAdmin?: boolean; roleIds?: string[] } = {};
  if (typeof input.superAdmin === "boolean") out.superAdmin = input.superAdmin;
  if (input.roleIds !== undefined) out.roleIds = await existingRoleIds(input.roleIds);

  if (out.superAdmin === undefined && out.roleIds === undefined && typeof input.role === "string") {
    if (input.role === "OWNER") out.superAdmin = true;
    else if (LEGACY_ROLE[input.role]) {
      out.superAdmin = false;
      out.roleIds = await existingRoleIds([LEGACY_ROLE[input.role]]);
    }
  }
  return out;
}

// ── Create (invite) ───────────────────────────────────────────────

export interface CreateInput extends AccessInput {
  email: string;
  displayName: string;
  password: string;
}

export async function createAdmin(
  actorId: string,
  input: CreateInput,
): Promise<AdminDto> {
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.adminUser.findUnique({ where: { email } });
  if (existing) throw new Error("An admin with that email already exists.");

  const access = await resolveAccess(input);
  const superAdmin = access.superAdmin ?? false;
  const roleIds = superAdmin ? [] : (access.roleIds ?? []);
  if (!superAdmin && roleIds.length === 0) {
    throw new Error("Pick at least one role, or make them a Super Admin.");
  }

  const passwordHash = await hashPassword(input.password);
  const row = await prisma.adminUser.create({
    data: {
      email,
      displayName: input.displayName.trim(),
      passwordHash,
      role: superAdmin ? "OWNER" : "ADMIN",
      teamRoles: { create: roleIds.map((roleId) => ({ roleId })) },
    },
    include: withRoles,
  });

  await logAdminAction({
    adminId: actorId,
    action: AdminAction.USER_CREATED,
    meta: {
      kind: "admin",
      adminTargetId: row.id,
      email: row.email,
      superAdmin,
      roles: row.teamRoles.map((t) => t.role.name),
    } as unknown as Prisma.InputJsonValue,
  });

  return toDto(row);
}

// ── Update ────────────────────────────────────────────────────────

export interface UpdateInput extends AccessInput {
  displayName?: string;
  email?: string;
}

export async function updateAdmin(
  actorId: string,
  id: string,
  input: UpdateInput,
): Promise<AdminDto> {
  const before = await prisma.adminUser.findUnique({ where: { id }, include: withRoles });
  if (!before) throw new Error("Admin not found");

  const data: Prisma.AdminUserUpdateInput = {};
  const diff: Record<string, { from: unknown; to: unknown }> = {};

  if (input.displayName !== undefined && input.displayName !== before.displayName) {
    data.displayName = input.displayName.trim();
    diff.displayName = { from: before.displayName, to: input.displayName };
  }
  if (input.email !== undefined && input.email.trim().toLowerCase() !== before.email) {
    data.email = input.email.trim().toLowerCase();
    diff.email = { from: before.email, to: input.email };
  }
  const access = await resolveAccess(input);
  const wasSuper = before.role === "OWNER";
  const willBeSuper = access.superAdmin ?? wasSuper;
  const rolesBefore = before.teamRoles.map((t) => t.role.id);
  const rolesAfter = willBeSuper ? rolesBefore : (access.roleIds ?? rolesBefore);
  const accessDiff: Record<string, unknown> = {};

  if (wasSuper !== willBeSuper) {
    // Guard — taking Super Admin away must leave another active one.
    if (wasSuper) await assertNotLastOwner(id, "demote");
    data.role = willBeSuper ? "OWNER" : "ADMIN";
    accessDiff.superAdmin = { from: wasSuper, to: willBeSuper };
  }
  if (!willBeSuper && rolesAfter.length === 0) {
    throw new Error("Pick at least one role, or make them a Super Admin.");
  }
  const added = rolesAfter.filter((r) => !rolesBefore.includes(r));
  const removed = rolesBefore.filter((r) => !rolesAfter.includes(r));
  if (added.length || removed.length) {
    data.teamRoles = {
      deleteMany: removed.length ? { roleId: { in: removed } } : undefined,
      create: added.map((roleId) => ({ roleId })),
    };
  }

  if (Object.keys(diff).length === 0 && Object.keys(data).length === 0) return toDto(before);

  const updated = await prisma.adminUser.update({ where: { id }, data, include: withRoles });
  const names = (ids: string[], rows: { role: { id: string; name: string } }[]) =>
    ids.map((rid) => rows.find((t) => t.role.id === rid)?.role.name ?? rid);
  if (added.length || removed.length) {
    accessDiff.rolesAdded = names(added, updated.teamRoles);
    accessDiff.rolesRemoved = names(removed, before.teamRoles);
  }

  if (Object.keys(diff).length > 0) {
    await logAdminAction({
      adminId: actorId,
      action: AdminAction.USER_UPDATED,
      meta: {
        kind: "admin",
        adminTargetId: id,
        diff,
      } as unknown as Prisma.InputJsonValue,
    });
  }
  if (Object.keys(accessDiff).length > 0) {
    await logAdminAction({
      adminId: actorId,
      action: AdminAction.ADMIN_ACCESS_CHANGED,
      meta: {
        kind: "admin",
        adminTargetId: id,
        ...accessDiff,
      } as unknown as Prisma.InputJsonValue,
    });
  }
  return toDto(updated);
}

// ── Activate / deactivate ────────────────────────────────────────

export async function setActive(
  actorId: string,
  id: string,
  active: boolean,
  reason?: string,
): Promise<AdminDto> {
  if (actorId === id && !active) {
    throw new Error("You can't deactivate your own account.");
  }
  if (!active) {
    const before = await prisma.adminUser.findUnique({
      where: { id },
      select: { role: true, isActive: true },
    });
    if (before?.role === "OWNER" && before.isActive) {
      await assertNotLastOwner(id, "deactivate");
    }
  }

  const updated = await prisma.adminUser.update({
    where: { id },
    include: withRoles,
    // Deactivating also revokes every cookie, so switching the account
    // back on later doesn't quietly revive an old (maybe stolen) one.
    data: active ? { isActive: true } : { isActive: false, sessionsValidFrom: new Date() },
  });
  await logAdminAction({
    adminId: actorId,
    action: active ? AdminAction.USER_ACTIVATED : AdminAction.USER_DEACTIVATED,
    reason,
    meta: {
      kind: "admin",
      adminTargetId: id,
    } as unknown as Prisma.InputJsonValue,
  });
  return toDto(updated);
}

// ── Delete ────────────────────────────────────────────────────────

export async function deleteAdmin(
  actorId: string,
  id: string,
  reason?: string,
): Promise<void> {
  if (actorId === id) {
    throw new Error("You can't delete your own account.");
  }
  const before = await prisma.adminUser.findUnique({
    where: { id },
    select: { role: true, isActive: true, email: true, displayName: true },
  });
  if (!before) return;
  if (before.role === "OWNER" && before.isActive) {
    await assertNotLastOwner(id, "delete");
  }
  await prisma.adminUser.delete({ where: { id } });
  await logAdminAction({
    adminId: actorId,
    action: AdminAction.USER_DELETED,
    reason,
    meta: {
      kind: "admin",
      adminTargetId: id,
      email: before.email,
      displayName: before.displayName,
      role: before.role,
    } as unknown as Prisma.InputJsonValue,
  });
}

// ── Password reset (admin-initiated) ─────────────────────────────

/**
 * Sets a new password on the target admin and returns it once so the
 * calling admin can hand it over out-of-band. We do not email the
 * plaintext password — that's an audit / phishing footgun.
 */
export async function resetAdminPassword(
  actorId: string,
  id: string,
  newPassword: string,
): Promise<void> {
  if (newPassword.length < 8) {
    throw new Error("Password must be at least 8 characters.");
  }
  const passwordHash = await hashPassword(newPassword);
  await prisma.adminUser.update({
    where: { id },
    // A new password signs that admin out everywhere: a cookie taken
    // with the old password must not outlive it.
    data: { passwordHash, sessionsValidFrom: new Date() },
  });
  await logAdminAction({
    adminId: actorId,
    action: AdminAction.USER_PASSWORD_RESET_SENT,
    meta: {
      kind: "admin",
      adminTargetId: id,
      via: "admin-set",
    } as unknown as Prisma.InputJsonValue,
  });
}

/** Random-ish password suggestion. Base64url of 12 random bytes
 *  → 16 chars, no lookalikes. Used by the invite modal as a
 *  one-click starter password. */
export function suggestPassword(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Buffer.from(bytes)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "")
    .replace(/[Il01O]/g, "x");
}
