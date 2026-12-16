/** PATCH /api/user/education/courses/[id]/curriculum/classes/[sessionId] { moduleId: id | null } → { curriculum }: put a class into a module (the teacher). */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { setClassModule } from "@/lib/course-curriculum";
import { bodyOf, eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string; sessionId: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, sessionId } = await params;
  try {
    const body = await bodyOf(request);
    return NextResponse.json({ curriculum: await setClassModule(id, sessionId, auth.id, body.moduleId) });
  } catch (err) {
    return eduError(err);
  }
}
