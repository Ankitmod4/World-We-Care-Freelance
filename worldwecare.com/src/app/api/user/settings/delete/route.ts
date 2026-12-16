/**
 * POST — erase the account.
 *
 * Two gates, because this one cannot be undone:
 *   • the current password, same as every other account-level action
 *   • the word DELETE typed out, so a mis-click on a phone can't do it
 * And a third when they are owed money — see below.
 *
 * `deleteAccount` explains what goes and what is merely detached.
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { clearUserCookie, requireUser } from "@/lib/user-auth";
import { verifyPassword } from "@/lib/password";
import { deleteAccount } from "@/lib/account";
import { sendAccountDeletedEmail } from "@/lib/member-emails";
import { formatCents, moneyOwedTo } from "@/lib/payments";
import { DELETE_CONFIRM_WORD } from "@/lib/delete-confirm";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;

  const body = (await request.json().catch(() => ({}))) as {
    currentPassword?: unknown;
    confirm?: unknown;
    giveUpBalance?: unknown;
  };

  if (typeof body.confirm !== "string" || body.confirm.trim() !== DELETE_CONFIRM_WORD) {
    return NextResponse.json(
      { error: `Type ${DELETE_CONFIRM_WORD} to confirm.` },
      { status: 400 },
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: auth.id },
    select: { passwordHash: true, email: true, displayName: true, emailVerifiedAt: true },
  });
  if (
    !user ||
    typeof body.currentPassword !== "string" ||
    !(await verifyPassword(body.currentPassword, user.passwordHash))
  ) {
    return NextResponse.json(
      { error: "That's not your current password." },
      { status: 400 },
    );
  }

  // Deleting takes the payout details with it, so money still owed
  // could never be sent. A withdrawal on its way has to finish first. A
  // balance can be given up, because somebody with $3 and no way to
  // withdraw it must still be able to leave — but only knowingly.
  const owed = await moneyOwedTo(auth.id);
  if (owed && owed.openPayoutCents > 0) {
    return NextResponse.json(
      {
        error: "You have a withdrawal waiting to be sent. Cancel it, or wait until it's paid, then delete your account.",
        code: "PAYOUT_OPEN",
      },
      { status: 409 },
    );
  }
  if (owed && body.giveUpBalance !== true) {
    return NextResponse.json(
      {
        error: `You still have ${formatCents(owed.balanceCents, owed.currency)} in donations. Withdraw it first, or delete your account and leave it with us.`,
        code: "BALANCE_OWED",
        balanceCents: owed.balanceCents,
        currency: owed.currency,
      },
      { status: 409 },
    );
  }

  // A teacher with students who paid for places: deleting would take their
  // courses and those places with it, with nobody refunded. The team settles
  // the refunds first.
  const paidPlaces = await prisma.courseEnrollment.count({
    where: { status: "ACTIVE", paidDonationId: { not: null }, course: { teacherId: auth.id } },
  });
  if (paidPlaces > 0) {
    return NextResponse.json(
      {
        error: `${paidPlaces} student(s) paid for places on your courses. Contact support so they can be refunded before you delete your account.`,
        code: "PAID_STUDENTS",
      },
      { status: 409 },
    );
  }

  let removed;
  try {
    removed = await deleteAccount(auth.id);
  } catch {
    return NextResponse.json(
      { error: "Couldn't finish deleting the account. Nothing was lost — try again." },
      { status: 500 },
    );
  }

  // Only to a confirmed address: never mail someone who never proved it was theirs.
  if (user.emailVerifiedAt) void sendAccountDeletedEmail(user);
  await clearUserCookie();
  return NextResponse.json({ ok: true, removed });
}
