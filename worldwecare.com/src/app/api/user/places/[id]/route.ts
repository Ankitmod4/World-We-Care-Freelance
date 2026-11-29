/**
 * GET /api/user/places/[slug] — one APPROVED place for the app (was web-only):
 * card fields plus photos, about, contact details, opening hours and the
 * viewer's saved flag. Counts a view, like the web page.
 * (The folder is [id] because the sibling save/report routes take the id.)
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { getPlaceBySlug, recordPlaceView } from "@/lib/places";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id: slug } = await params;
  const place = await getPlaceBySlug(slug, auth.id);
  if (!place) return NextResponse.json({ error: "Not found" }, { status: 404 });
  void recordPlaceView(place.id);
  return NextResponse.json({ place });
}
