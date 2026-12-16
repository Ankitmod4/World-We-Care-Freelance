/**
 * POST /api/user/education/bookings/[bookingId] → { item: BookingDto }
 *   { action: "accept", meetingUrl? }  the teacher: creates the private class and tells the learner's account
 *   { action: "decline", reply? }      the teacher
 *   { action: "cancel", reason? }      the teacher or the learner's account (an accepted one cancels its class);
 *                                      the other side is told
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { bodyOf, eduError } from "@/lib/education-route";
import { actOnBooking } from "@/lib/course-booking";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ bookingId: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json({ item: await actOnBooking((await params).bookingId, auth, await bodyOf(request)) });
  } catch (err) {
    return eduError(err);
  }
}
