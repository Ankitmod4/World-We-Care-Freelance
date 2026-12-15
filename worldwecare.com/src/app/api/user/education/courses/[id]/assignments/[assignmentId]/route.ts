/**
 * PATCH  /api/user/education/courses/[id]/assignments/[assignmentId] — the teacher: any field of POST …/assignments
 *        → { item }. A quiz's questions are locked once someone has answered it.
 * DELETE → { ok: true }. Handed-in work goes with it.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { bodyOf, eduError } from "@/lib/education-route";
import { deleteAssignment, updateAssignment } from "@/lib/course-assignments";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; assignmentId: string }> };

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, assignmentId } = await params;
  try {
    return NextResponse.json({ item: await updateAssignment(id, assignmentId, auth.id, await bodyOf(request)) });
  } catch (err) {
    return eduError(err);
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, assignmentId } = await params;
  try {
    await deleteAssignment(id, assignmentId, auth.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return eduError(err);
  }
}
