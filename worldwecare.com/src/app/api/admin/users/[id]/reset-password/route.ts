/**
 * POST /api/admin/users/[id]/reset-password
 *
 * Sends the member the same `password_reset` email as "Forgot
 * password": a real single-use token, valid for 10 minutes. Minting it
 * invalidates any earlier reset link for that member.
 *
 * WHEN EMAIL IS SWITCHED OFF there is no other way back into an
 * account, so an admin (not a moderator) gets the link itself, to hand
 * over through support after checking who they are talking to. That is
 * a key to the account: it is admin-only, logged, single-use and
 * expires in 10 minutes like the emailed one.
 */

import { AdminAction, type Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin, hasPermission } from "@/lib/admin-auth";
import { createToken, RESET_TTL_MINUTES, sendPasswordResetEmail } from "@/lib/verification";
import { logAdminAction } from "@/lib/admin-action-log";
import { appBaseUrl } from "@/lib/app-url";
import { emailSendingEnabled } from "@/lib/email";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (!(await emailSendingEnabled())) {
    // A reset link is a way into the account: same permission as
    // changing the account's email.
    if (!hasPermission(auth, "members.accounts")) {
      return NextResponse.json(
        { ok: false, error: "Email is switched off. Ask a Super Admin to create a reset link for this member." },
        { status: 403 },
      );
    }
    const token = await createToken(user.id, "PASSWORD_RESET");
    const base = appBaseUrl(request);
    const link = `${base.endsWith("/") ? base : `${base}/`}reset-password?token=${token}`;
    await logAdminAction({
      adminId: auth.id,
      action: AdminAction.USER_PASSWORD_RESET_SENT,
      targetUserId: id,
      meta: { via: "manual-link" } as Prisma.InputJsonValue,
      userFacingMessage: "An admin created a password reset link for you.",
    });
    return NextResponse.json({ ok: true, manualLink: link, expiresInMinutes: RESET_TTL_MINUTES });
  }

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
