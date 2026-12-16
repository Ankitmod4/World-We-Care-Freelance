/**
 * GET /api/user/education/bookings → BookingInboxDto: the verified teacher's one-to-one requests
 * across their courses (waiting, accepted and to come, and the recent past).
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { eduError } from "@/lib/education-route";
import { teacherInbox } from "@/lib/course-booking";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json(await teacherInbox(auth.id), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return eduError(err);
  }
}
