/**
 * GET  /api/admin/users/[id] — full user row
 * PUT  /api/admin/users/[id] — partial update (displayName, email,
 *                              avatarUrl, anonymousByDefault)
 * DELETE /api/admin/users/[id] — hard delete (permanent)
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, hasPermission } from "@/lib/admin-auth";
import {
  deleteUserAdmin,
  getUserAdmin,
  MoneyOwed,
  updateUserAdmin,
} from "@/lib/users-admin";
import { publicError } from "@/lib/public-error";
import { prisma } from "@/lib/db";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const user = await getUserAdmin(id);
  if (!user) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ item: user });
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
    avatarUrl?: string | null;
    anonymousByDefault?: boolean;
  };
  // Changing the address is changing who can reset the password, so
  // it is an account-ownership decision, not moderation.
  // The edit forms send every field, so only a real change counts.
  const current =
    body.email !== undefined && !hasPermission(auth, "members.accounts")
      ? await prisma.user.findUnique({ where: { id }, select: { email: true } })
      : null;
  if (current && body.email!.trim().toLowerCase() !== current.email) {
    return NextResponse.json(
      { error: "Your role can't change a member's email. Ask a Super Admin." },
      { status: 403 },
    );
  }
  try {
    const user = await updateUserAdmin(auth.id, id, body);
    return NextResponse.json({ item: user });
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
  const body = (await request.json().catch(() => ({}))) as { reason?: string };
  try {
    await deleteUserAdmin(auth.id, id, body.reason);
  } catch (err) {
    if (err instanceof MoneyOwed) return NextResponse.json({ error: err.message }, { status: 409 });
    throw err;
  }
  return NextResponse.json({ ok: true });
}
