/**
 * GET|HEAD /api/user/education/lesson-videos/[assetId]
 *
 * Streams a lesson video (course material of kind VIDEO), with HTTP Range
 * support (206) so players can seek. Only for the course's teacher, accounts
 * with an active enrolment (a learner or an enrolled child's parent) and
 * admins with education.manage: the member's or admin's cookie, or a signed
 * address from POST …/courses/[id]/materials/[materialId]/link (the app's
 * player). Everyone else gets 401/403; never cached. See lib/lesson-video.
 */
import { NextRequest } from "next/server";
import { lessonVideoResponse } from "@/lib/lesson-video";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ assetId: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  return lessonVideoResponse(request, (await params).assetId, "video");
}

export async function HEAD(request: NextRequest, { params }: Ctx) {
  return lessonVideoResponse(request, (await params).assetId, "video");
}
