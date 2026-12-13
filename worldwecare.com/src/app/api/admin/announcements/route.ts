/**
 * GET  /api/admin/announcements?page= → { items, total, page, perPage, audiences: { ALL: n, TEACHERS: n, … } }.
 * POST /api/admin/announcements — { title (3–120), body (3–1000), audience, actionUrl? ("/path" or https) }
 *      → { id, recipients }. members.announce. Logged.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { AnnouncementError, audienceSizes, listAnnouncements, sendAnnouncement } from "@/lib/announcements";
import { pageParam } from "@/lib/query-params";
import { publicError } from "@/lib/public-error";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const [list, audiences] = await Promise.all([listAnnouncements(pageParam(request.nextUrl.searchParams) ?? 1), audienceSizes()]);
  return NextResponse.json({ ...list, audiences });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    return NextResponse.json(await sendAnnouncement(auth, b), { status: 201 });
  } catch (err) {
    if (err instanceof AnnouncementError) return NextResponse.json({ error: err.message }, { status: err.status });
    return NextResponse.json({ error: publicError(err) }, { status: 400 });
  }
}
