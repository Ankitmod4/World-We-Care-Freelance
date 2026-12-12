/**
 * Admin roles (requirement section 7): named permission sets that the
 * Super Admin creates and hands out. One admin can hold several.
 *
 * Every change lands in the audit log. A role can't be deleted while
 * someone holds it, so nobody silently loses access.
 */

import { AdminAction, type AdminTeamRole, type Prisma } from "@prisma/client";
import { prisma } from "./db";
import { logAdminAction } from "./admin-action-log";
import { cleanPermissions, type AdminPermission } from "./admin-permissions";

export interface RoleDto {
  id: string;
  name: string;
  description: string | null;
  permissions: AdminPermission[];
  isBuiltIn: boolean;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
}

function toDto(r: AdminTeamRole & { _count: { members: number } }): RoleDto {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    permissions: cleanPermissions(r.permissions),
    isBuiltIn: r.isBuiltIn,
    memberCount: r._count.members,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

const withCount = { _count: { select: { members: true } } } as const;

export async function listRoles(): Promise<RoleDto[]> {
  const rows = await prisma.adminTeamRole.findMany({
    include: withCount,
    // Built-in roles in the requirement's order of mention would need a
    // column; by name is predictable and easy to scan.
    orderBy: [{ name: "asc" }],
  });
  return rows.map(toDto);
}

export async function getRole(id: string): Promise<{
  item: RoleDto;
  members: { id: string; displayName: string; email: string; isActive: boolean }[];
} | null> {
  const row = await prisma.adminTeamRole.findUnique({
    where: { id },
    include: {
      ...withCount,
      members: {
        select: { admin: { select: { id: true, displayName: true, email: true, isActive: true } } },
        orderBy: { admin: { displayName: "asc" } },
      },
    },
  });
  if (!row) return null;
  return { item: toDto(row), members: row.members.map((m) => m.admin) };
}

export interface RoleInput {
  name?: unknown;
  description?: unknown;
  permissions?: unknown;
}

function cleanName(v: unknown): string {
  const name = typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
  if (name.length < 2 || name.length > 80) throw new Error("Give the role a name of 2 to 80 characters.");
  return name;
}

function cleanDescription(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== "string") throw new Error("The description must be text.");
  const d = v.trim();
  if (d.length > 300) throw new Error("Keep the description under 300 characters.");
  return d || null;
}

async function assertNameFree(name: string, exceptId?: string): Promise<void> {
  const clash = await prisma.adminTeamRole.findFirst({
    where: { name, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true },
  });
  if (clash) throw new Error("There's already a role with that name.");
}

export async function createRole(actorId: string, input: RoleInput): Promise<RoleDto> {
  const name = cleanName(input.name);
  const description = cleanDescription(input.description);
  const permissions = cleanPermissions(input.permissions);
  await assertNameFree(name);
  const row = await prisma.adminTeamRole.create({
    data: { name, description, permissions },
    include: withCount,
  });
  await logAdminAction({
    adminId: actorId,
    action: AdminAction.ADMIN_ROLE_CREATED,
    meta: { roleId: row.id, name, permissions } as unknown as Prisma.InputJsonValue,
  });
  return toDto(row);
}

export async function updateRole(actorId: string, id: string, input: RoleInput): Promise<RoleDto> {
  const before = await prisma.adminTeamRole.findUnique({ where: { id } });
  if (!before) throw new Error("That role no longer exists.");

  const data: Prisma.AdminTeamRoleUpdateInput = {};
  const diff: Record<string, unknown> = {};
  if (input.name !== undefined) {
    const name = cleanName(input.name);
    if (name !== before.name) {
      await assertNameFree(name, id);
      data.name = name;
      diff.name = { from: before.name, to: name };
    }
  }
  if (input.description !== undefined) {
    const description = cleanDescription(input.description);
    if (description !== before.description) {
      data.description = description;
      diff.description = true;
    }
  }
  if (input.permissions !== undefined) {
    const was = cleanPermissions(before.permissions);
    const now = cleanPermissions(input.permissions);
    const added = now.filter((p) => !was.includes(p));
    const removed = was.filter((p) => !now.includes(p));
    if (added.length || removed.length) {
      data.permissions = now;
      diff.permissions = { added, removed };
    }
  }

  if (Object.keys(diff).length === 0) {
    const same = await prisma.adminTeamRole.findUniqueOrThrow({ where: { id }, include: withCount });
    return toDto(same);
  }
  const row = await prisma.adminTeamRole.update({ where: { id }, data, include: withCount });
  await logAdminAction({
    adminId: actorId,
    action: AdminAction.ADMIN_ROLE_UPDATED,
    meta: { roleId: id, name: row.name, diff } as unknown as Prisma.InputJsonValue,
  });
  return toDto(row);
}

export async function deleteRole(actorId: string, id: string): Promise<void> {
  const row = await prisma.adminTeamRole.findUnique({ where: { id }, include: withCount });
  if (!row) return;
  if (row._count.members > 0) {
    throw new Error(
      row._count.members === 1
        ? "One admin still holds this role. Take it away from them first."
        : `${row._count.members} admins still hold this role. Take it away from them first.`,
    );
  }
  await prisma.adminTeamRole.delete({ where: { id } });
  await logAdminAction({
    adminId: actorId,
    action: AdminAction.ADMIN_ROLE_DELETED,
    meta: { roleId: id, name: row.name, permissions: cleanPermissions(row.permissions) } as unknown as Prisma.InputJsonValue,
  });
}

/** The ids that exist, from a list sent by a client. */
export async function existingRoleIds(ids: unknown): Promise<string[]> {
  if (!Array.isArray(ids)) return [];
  const wanted = [...new Set(ids.filter((v): v is string => typeof v === "string"))].slice(0, 50);
  if (wanted.length === 0) return [];
  const rows = await prisma.adminTeamRole.findMany({ where: { id: { in: wanted } }, select: { id: true } });
  if (rows.length !== wanted.length) throw new Error("One of those roles no longer exists. Reload and try again.");
  return rows.map((r) => r.id);
}
