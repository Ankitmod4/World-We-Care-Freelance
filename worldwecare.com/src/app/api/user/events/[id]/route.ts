/**
 * GET /api/user/events/[slug] — event detail for the app (was web-only):
 * description, photos, address, join link, chat room, the viewer's RSVP
 * ("going") and the first attendees. APPROVED or CANCELLED events only.
 * (The folder is [id] because the sibling rsvp route takes the id.)
 */
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/user-auth";
import { getEventBySlug, listAttendees } from "@/lib/events";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: slug } = await params;
  const viewer = await getCurrentUser();
  const event = await getEventBySlug(slug, viewer?.id ?? null);
  if (!event) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const attendees = await listAttendees(event.id, 24);
  return NextResponse.json({
    event,
    attendees: attendees.map((a) => ({ userId: a.userId, name: a.nameSnapshot, avatar: a.avatarSnapshot })),
  });
}
