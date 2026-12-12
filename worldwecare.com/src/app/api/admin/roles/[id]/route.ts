/**
 * GET    /api/admin/roles/[id] — one role and who holds it
 * PUT    /api/admin/roles/[id] — rename, describe, change permissions
 * DELETE /api/admin/roles/[id] — only when nobody holds it
 *
 * Super Admin only. A permission change applies to everyone holding
 * the role on their very next request.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requireOwner } from "@/lib/admin-auth";
import { deleteRole, getRole, updateRole } from "@/lib/admin-roles";
import { publicError } from "@/lib/public-error";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const denied = requireOwner(auth);
  if (denied) return denied;
  const { id } = await params;
  const role = await getRole(id);
  if (!role) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(role);
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const denied = requireOwner(auth);
  if (denied) return denied;
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const item = await updateRole(auth.id, id, body);
    return NextResponse.json({ item });
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Couldn't save the role.") }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const denied = requireOwner(auth);
  if (denied) return denied;
  const { id } = await params;
  try {
    await deleteRole(auth.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Couldn't delete the role.") }, { status: 400 });
  }
}
