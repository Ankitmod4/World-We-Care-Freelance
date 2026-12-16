/**
 * GET    /api/user/education/courses/[id]/curriculum/lessons/[lessonId]?learner= → LessonDetail
 *        (the teacher and accounts with an active enrolment; 403 for anyone else)
 * PATCH  { title?, body?, moduleId?, materialId?, durationMin? } → { curriculum } (the teacher)
 * DELETE → { curriculum } (the teacher; learners' ticks for it go too)
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { deleteLesson, getLesson, updateLesson } from "@/lib/course-curriculum";
import { bodyOf, eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; lessonId: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, lessonId } = await params;
  try {
    return NextResponse.json(await getLesson(id, lessonId, auth.id, request.nextUrl.searchParams.get("learner")), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return eduError(err);
  }
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, lessonId } = await params;
  try {
    return NextResponse.json({ curriculum: await updateLesson(id, lessonId, auth.id, await bodyOf(request)) });
  } catch (err) {
    return eduError(err);
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, lessonId } = await params;
  try {
    return NextResponse.json({ curriculum: await deleteLesson(id, lessonId, auth.id) });
  } catch (err) {
    return eduError(err);
  }
}
