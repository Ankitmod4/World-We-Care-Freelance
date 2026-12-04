/**
 * PUT    /api/admin/geography/regions/[id] — update
 * DELETE /api/admin/geography/regions/[id] — delete (blocks if it has children)
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { deleteRegion, updateRegion } from "@/lib/geography-admin";
import { publicError } from "@/lib/public-error";

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    code?: string;
    slug?: string;
    sortOrder?: number;
    isActive?: boolean;
  };
  try {
    await updateRegion(id, body);
    return NextResponse.json({ ok: true });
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
  const { id } = await params;
  try {
    await deleteRegion(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: publicError(err, "Delete failed") },
      { status: 400 },
    );
  }
}
