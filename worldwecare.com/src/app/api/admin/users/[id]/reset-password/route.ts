/**
 * POST /api/admin/users/[id]/reset-password
 *
 * Sends the member the same `password_reset` email as "Forgot
 * password": a real single-use token, valid for 10 minutes. Minting it
 * invalidates any earlier reset link for that member.
 */

import { AdminAction, type Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-auth";
import { sendPasswordResetEmail } from "@/lib/verification";
import { logAdminAction } from "@/lib/admin-action-log";
import { appBaseUrl } from "@/lib/app-url";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const result = await sendPasswordResetEmail(user, appBaseUrl(request));

  await logAdminAction({
    adminId: auth.id,
    action: AdminAction.USER_PASSWORD_RESET_SENT,
    targetUserId: id,
    meta: { ok: result.ok, error: result.error ?? null } as Prisma.InputJsonValue,
    userFacingMessage: "An admin triggered a password reset email.",
  });

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error ?? "Send failed" },
      { status: 400 },
    );
  }
  return NextResponse.json({ ok: true });
}
