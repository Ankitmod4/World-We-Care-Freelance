/**
 * GET /api/user/education/courses/[id]/curriculum?learner=self|<child id> → CourseCurriculum
 *     The outline (modules → lessons and classes) for anyone who can see the course page,
 *     signed in or not; enrolled learners also get their done ticks and progress (for the
 *     learner asked for, else themself, else their first enrolled child).
 * PUT { modules: [ids…] } or { moduleId: id | null, lessons: [ids…] } → { curriculum } (the teacher): new order.
 */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, requireUser } from "@/lib/user-auth";
import { getCurriculum, reorderCurriculum } from "@/lib/course-curriculum";
import { bodyOf, eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  const viewer = await getCurrentUser();
  try {
    const curriculum = await getCurriculum((await params).id, viewer?.id ?? null, request.nextUrl.searchParams.get("learner"));
    return NextResponse.json(curriculum, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return eduError(err);
  }
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json({ curriculum: await reorderCurriculum((await params).id, auth.id, await bodyOf(request)) });
  } catch (err) {
    return eduError(err);
  }
}
