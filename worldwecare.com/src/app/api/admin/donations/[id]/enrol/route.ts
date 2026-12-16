/**
 * POST — enrol the learner a paid course fee was for, by hand, when the
 * automatic enrolment didn't happen (Finance; PDF 5.2 "automated enrollment").
 * → { enrolled: boolean }. False when there is nothing to enrol (the course
 * or the child's profile is gone, or the place is already held by another
 * payment): refund it instead.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireMoneyAdmin } from "@/lib/admin-auth";
import { fulfillCoursePurchase } from "@/lib/courses";
import { logAdminAction } from "@/lib/admin-action-log";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireMoneyAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const d = await prisma.donation.findUnique({ where: { id }, select: { purpose: true, status: true, donorUserId: true, courseId: true } });
  if (!d || d.purpose !== "COURSE_FEE") return NextResponse.json({ error: "That isn't a course payment." }, { status: 404 });
  if (d.status !== "SUCCEEDED") return NextResponse.json({ error: "Only a paid, unrefunded course payment can enrol someone." }, { status: 409 });
  const enrolled = await fulfillCoursePurchase(id).catch(() => false);
  if (enrolled) {
    await logAdminAction({ adminId: auth.id, action: "USER_UPDATED", targetUserId: d.donorUserId, reason: "Enrolled by hand after a paid course fee", meta: { donationId: id, courseId: d.courseId } });
  }
  return NextResponse.json({ enrolled });
}
