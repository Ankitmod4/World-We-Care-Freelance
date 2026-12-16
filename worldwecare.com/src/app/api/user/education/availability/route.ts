/**
 * GET /api/user/education/availability → AvailabilityDto: the verified teacher's weekly one-to-one times.
 * PUT { ranges: [{ weekday 0–6 (Sunday = 0), startMinute, endMinute }], timezone? } → the same. Replaces the week.
 *     The zone is the teacher profile's; `timezone` (the device's) is used only when the profile has none.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { bodyOf, eduError } from "@/lib/education-route";
import { getAvailability, saveAvailability } from "@/lib/course-booking";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json(await getAvailability(auth.id), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return eduError(err);
  }
}

export async function PUT(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json(await saveAvailability(auth.id, await bodyOf(request)));
  } catch (err) {
    return eduError(err);
  }
}
