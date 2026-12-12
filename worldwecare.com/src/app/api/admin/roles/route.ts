/**
 * GET  /api/admin/roles — every role, plus the permission catalogue
 * POST /api/admin/roles — create a role
 *
 * Super Admin only (see API_RULES in src/lib/admin-permissions.ts).
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requireOwner } from "@/lib/admin-auth";
import { PERMISSION_GROUPS } from "@/lib/admin-permissions";
import { createRole, listRoles } from "@/lib/admin-roles";
import { publicError } from "@/lib/public-error";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const denied = requireOwner(auth);
  if (denied) return denied;
  return NextResponse.json({ items: await listRoles(), groups: PERMISSION_GROUPS });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const denied = requireOwner(auth);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const item = await createRole(auth.id, body);
    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Couldn't create the role.") }, { status: 400 });
  }
}
