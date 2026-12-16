/**
 * GET /api/user/education/lesson-videos/[assetId]/poster
 * The lesson video's thumbnail (JPEG). Same rule as the video itself (lib/lesson-video).
 */
import { NextRequest } from "next/server";
import { lessonVideoResponse } from "@/lib/lesson-video";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ assetId: string }> }) {
  return lessonVideoResponse(request, (await params).assetId, "poster");
}
