/**
 * "Add to calendar" for one class, as an .ics file. The teacher and learners who may attend it.
 *
 * GET  …/courses/[id]/sessions/[sessionId]/calendar          — the file, for the signed-in member.
 * GET  …/calendar?token=…                                    — the same, from a link made by POST (the app).
 * POST …/calendar                                            → { url, expiresInMinutes } — a ten-minute link for this class only.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { appBaseUrl } from "@/lib/app-url";
import { eduError } from "@/lib/education-route";
import { CALENDAR_LINK_MINUTES, buildIcs, calendarToken, classForCalendar, icsResponseHeaders, memberFromCalendarToken } from "@/lib/class-calendar";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string; sessionId: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  const { id, sessionId } = await params;
  const token = request.nextUrl.searchParams.get("token");
  let userId: string;
  if (token) {
    const who = await memberFromCalendarToken(token, sessionId);
    if (!who) {
      return new NextResponse("This calendar link has expired. Open the class in the app and press Add to calendar again.", {
        status: 410,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
    userId = who;
  } else {
    const auth = await requireUser(request);
    if (auth instanceof NextResponse) return auth;
    userId = auth.id;
  }
  try {
    const c = await classForCalendar(id, sessionId, userId);
    return new NextResponse(buildIcs([c], appBaseUrl(request), c.courseTitle), { headers: icsResponseHeaders(`class-${c.startsAt.toISOString().slice(0, 10)}.ics`) });
  } catch (err) {
    return eduError(err);
  }
}

export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, sessionId } = await params;
  try {
    // Check now, so the app shows the reason instead of a browser error page.
    await classForCalendar(id, sessionId, auth.id);
    const token = await calendarToken(auth.id, sessionId);
    return NextResponse.json({
      url: `${appBaseUrl(request).replace(/\/$/, "")}/api/user/education/courses/${encodeURIComponent(id)}/sessions/${encodeURIComponent(sessionId)}/calendar?token=${encodeURIComponent(token)}`,
      expiresInMinutes: CALENDAR_LINK_MINUTES,
    });
  } catch (err) {
    return eduError(err);
  }
}
