/** POST /api/user/education/courses/[id]/roster/[enrollmentId] — { reason? }: the teacher removes a student. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { removeStudent } from "@/lib/courses";
import { bodyOf, eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; enrollmentId: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, enrollmentId } = await params;
  try {
    const b = await bodyOf(request);
    return NextResponse.json({ students: await removeStudent(id, enrollmentId, auth.id, b.reason) });
  } catch (err) {
    return eduError(err);
  }
}
