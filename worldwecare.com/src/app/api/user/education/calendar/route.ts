/**
 * "Download my classes": every upcoming class of the member and their children, as one .ics.
 *
 * GET  /api/user/education/calendar            — the file, for the signed-in member.
 * GET  /api/user/education/calendar?token=…    — the same, from a link made by POST (the app's browser has no session).
 * POST /api/user/education/calendar            → { url, expiresInMinutes } — a ten-minute link, for the app.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { appBaseUrl } from "@/lib/app-url";
import { CALENDAR_LINK_MINUTES, buildIcs, calendarToken, icsResponseHeaders, memberFromCalendarToken, myUpcomingClasses } from "@/lib/class-calendar";

export const dynamic = "force-dynamic";

const SCOPE = "all";

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token");
  let userId: string;
  if (token) {
    const id = await memberFromCalendarToken(token, SCOPE);
    if (!id) {
      return new NextResponse("This calendar link has expired. Ask for a new one in the app: Education, My learning, Download my classes.", {
        status: 410,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
    userId = id;
  } else {
    const auth = await requireUser(request);
    if (auth instanceof NextResponse) return auth;
    userId = auth.id;
  }
  const classes = await myUpcomingClasses(userId);
  const ics = buildIcs(classes, appBaseUrl(request), "World We Care classes");
  return new NextResponse(ics, { headers: icsResponseHeaders("worldwecare-my-classes.ics") });
}

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const token = await calendarToken(auth.id, SCOPE);
  return NextResponse.json({
    url: `${appBaseUrl(request).replace(/\/$/, "")}/api/user/education/calendar?token=${encodeURIComponent(token)}`,
    expiresInMinutes: CALENDAR_LINK_MINUTES,
  });
}
