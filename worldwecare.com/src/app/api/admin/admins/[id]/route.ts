/**
 * GET  /api/admin/admins/[id] — single admin
 * PUT  /api/admin/admins/[id] — update displayName / email / access (Super Admin switch, roles)
 * DELETE /api/admin/admins/[id] — hard delete (guarded)
 */

import { AdminRole } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requireOwner } from "@/lib/admin-auth";
import { deleteAdmin, getAdmin, updateAdmin } from "@/lib/admins-admin";
import { publicError } from "@/lib/public-error";

const ROLES = new Set<string>(Object.values(AdminRole));

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const admin = await getAdmin(id);
  if (!admin) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ item: admin });
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as {
    displayName?: string;
    email?: string;
    role?: string;
    superAdmin?: unknown;
    roleIds?: unknown;
  };

  // Editing somebody else is Super Admin business. Editing your own
  // name or email is not — but changing ACCESS is, including your own,
  // which is the whole escalation this closes.
  const touchesAccess =
    body.role !== undefined || body.superAdmin !== undefined || body.roleIds !== undefined;
  if (auth.id !== id || touchesAccess) {
    const denied = requireOwner(auth);
    if (denied) return denied;
  }

  try {
    const admin = await updateAdmin(auth.id, id, {
      displayName: body.displayName,
      email: body.email,
      role:
        body.role && ROLES.has(body.role) ? (body.role as AdminRole) : undefined,
      superAdmin: body.superAdmin,
      roleIds: body.roleIds,
    });
    return NextResponse.json({ item: admin });
  } catch (err) {
    return NextResponse.json(
      { error: publicError(err, "Update failed") },
      { status: 400 },
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const denied = requireOwner(auth);
  if (denied) return denied;
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as { reason?: string };
  try {
    await deleteAdmin(auth.id, id, body.reason);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: publicError(err, "Delete failed") },
      { status: 400 },
    );
  }
}
