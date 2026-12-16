/**
 * PATCH  /api/user/education/courses/[id]/curriculum/modules/[moduleId] { title?, summary? } → { curriculum }
 * DELETE …/modules/[moduleId] → { curriculum }: its lessons and classes stay, in no module.
 * The teacher.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { deleteModule, updateModule } from "@/lib/course-curriculum";
import { bodyOf, eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; moduleId: string }> };

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, moduleId } = await params;
  try {
    return NextResponse.json({ curriculum: await updateModule(id, moduleId, auth.id, await bodyOf(request)) });
  } catch (err) {
    return eduError(err);
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, moduleId } = await params;
  try {
    return NextResponse.json({ curriculum: await deleteModule(id, moduleId, auth.id) });
  } catch (err) {
    return eduError(err);
  }
}
