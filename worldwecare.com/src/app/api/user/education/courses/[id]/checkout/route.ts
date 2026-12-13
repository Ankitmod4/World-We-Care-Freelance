/**
 * POST /api/user/education/courses/[id]/checkout — { learner?: "self" | <child id>, parentConsent? }
 *      → { url } of a Stripe Checkout page for a place on a paid course.
 *
 * The price is the course's, never the client's. Once Stripe confirms the
 * payment the learner is enrolled (src/lib/courses.ts fulfillCoursePurchase).
 * Bought on the website (question 1.7); the app opens the course page there.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { createCheckout, DonationRefused } from "@/lib/donations";
import { appBaseUrl } from "@/lib/app-url";
import { prisma } from "@/lib/db";
import { bodyOf } from "@/lib/education-route";
import { tooFast } from "@/lib/spam-guard";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "submission");
  if (slow) return slow;
  const { id } = await params;
  const course = await prisma.course.findFirst({ where: { OR: [{ id }, { slug: id }] }, select: { id: true, slug: true } });
  if (!course) return NextResponse.json({ error: "That course isn't there any more." }, { status: 404 });
  const b = await bodyOf(request);
  const base = appBaseUrl(request).replace(/\/+$/, "");
  const page = `${base}/education/courses/${course.slug}`;
  try {
    const result = await createCheckout({
      purpose: "COURSE_FEE",
      courseId: course.id,
      courseLearner: typeof b.learner === "string" ? b.learner : null,
      parentConsent: b.parentConsent === true,
      amountCents: 0, // replaced by the course's price
      donorUserId: auth.id,
      donorEmail: auth.email,
      successUrl: `${page}?paid=1`,
      cancelUrl: page,
    });
    return NextResponse.json({ ok: true, url: result.url });
  } catch (err) {
    if (err instanceof DonationRefused) return NextResponse.json({ error: err.message }, { status: 400 });
    console.error("[education] course checkout failed", err);
    return NextResponse.json({ error: "Payment couldn't start. Try again in a moment." }, { status: 502 });
  }
}
