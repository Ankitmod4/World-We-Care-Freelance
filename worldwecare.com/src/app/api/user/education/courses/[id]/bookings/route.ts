/**
 * GET  /api/user/education/courses/[id]/bookings → CourseBookingsDto: free one-to-one times for the next four
 *      weeks (UTC; learners enrolled in a bookable course, or a parent for a child) and the viewer's requests.
 *      The teacher gets every request on the course.
 * POST { learner?: "self" | childId, startsAt (one of the free times), note? } → CourseBookingsDto.
 *      Up to 3 requests waiting per learner; the teacher is told.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { bodyOf, eduError } from "@/lib/education-route";
import { tooFast } from "@/lib/spam-guard";
import { courseBookings, requestBooking } from "@/lib/course-booking";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json(await courseBookings((await params).id, auth.id), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return eduError(err);
  }
}

export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "comment");
  if (slow) return slow;
  try {
    return NextResponse.json(await requestBooking((await params).id, auth, await bodyOf(request)));
  } catch (err) {
    return eduError(err);
  }
}
