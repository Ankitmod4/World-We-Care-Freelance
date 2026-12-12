/**
 * POST /api/admin/admins/[id]/reset-password
 *
 * body: { password?: string }
 *   - If password is supplied, it becomes the new password.
 *   - If omitted, we generate a random one.
 *
 * Returns { newPassword } EXACTLY ONCE. The plaintext is never
 * stored, never re-fetchable — the calling admin has to copy it now.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requireOwner, setAdminCookie } from "@/lib/admin-auth";
import { resetAdminPassword, suggestPassword } from "@/lib/admins-admin";
import { publicError } from "@/lib/public-error";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const denied = requireOwner(auth);
  if (denied) return denied;
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as {
    password?: string;
  };
  const supplied = (body.password ?? "").trim();
  const newPassword = supplied || suggestPassword();
  try {
    await resetAdminPassword(auth.id, id, newPassword);
    // The reset revokes every cookie for that admin. When it is your
    // own account, hand this device a fresh one so you stay signed in
    // here and only the other devices are signed out.
    if (id === auth.id) await setAdminCookie(auth.id);
    return NextResponse.json({ ok: true, newPassword });
  } catch (err) {
    return NextResponse.json(
      { error: publicError(err, "Reset failed") },
      { status: 400 },
    );
  }
}
