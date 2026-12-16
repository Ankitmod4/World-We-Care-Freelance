/**
 * POST /api/user/education/courses/[id]/curriculum/lessons/[lessonId]/done { learner?, done?: boolean } → LessonDoneResponse
 * Marks the lesson done (done: false takes the tick off) for one of the account's learners with an
 * ACTIVE enrolment: themself, or a child (a parent marks for their child). `learner` is needed when
 * the account has several learners on the course.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { setLessonDone } from "@/lib/course-curriculum";
import { bodyOf, eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; lessonId: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, lessonId } = await params;
  try {
    return NextResponse.json(await setLessonDone(id, lessonId, auth.id, await bodyOf(request)));
  } catch (err) {
    return eduError(err);
  }
}
