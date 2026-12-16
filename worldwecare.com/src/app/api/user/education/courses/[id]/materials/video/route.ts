/**
 * POST /api/user/education/courses/[id]/materials/video?title=&note=&sessionId=  → { item } (201), the teacher.
 *      A lesson video: the RAW file as the body (not multipart), `Content-Type: video/*` and
 *      `x-filename` (URI-encoded), like /api/user/upload/video. Up to 500 MB whatever the
 *      site's video limit is. It converts in the background: the item's `video` shows the
 *      progress (poll GET …/materials), then READY or FAILED with the reason.
 * GET  → { maxMB } so the app can refuse a bigger file before sending it.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { addMaterialVideo } from "@/lib/course-materials";
import { LESSON_VIDEO_MAX_MB } from "@/lib/lesson-video";
import { eduError } from "@/lib/education-route";
import { tooFast } from "@/lib/spam-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// A 500 MB upload on a slow connection takes a while.
export const maxDuration = 900;

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "video");
  if (slow) return slow;
  const sp = request.nextUrl.searchParams;
  try {
    const item = await addMaterialVideo((await params).id, auth.id, request, {
      title: sp.get("title"),
      note: sp.get("note"),
      sessionId: sp.get("sessionId"),
    });
    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    return eduError(err);
  }
}

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ maxMB: LESSON_VIDEO_MAX_MB });
}
