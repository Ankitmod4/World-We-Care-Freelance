/** GET /api/user/education/teaching — the teacher's own courses, any status, plus their teacher status. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { listMyCourses } from "@/lib/courses";
import { teacherStatus } from "@/lib/teachers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const [courses, status] = await Promise.all([listMyCourses(auth.id), teacherStatus(auth.id)]);
  return NextResponse.json({ courses, isTeacher: status.verified, worksWithChildren: status.worksWithChildren });
}
