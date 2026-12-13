/** GET /api/user/education/teachers/[userId] → { teacher, courses }. Public; 404 unless a verified teacher. */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/user-auth";
import { getTeacherProfile } from "@/lib/teachers";
import { listCourses } from "@/lib/courses";

export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const teacher = await getTeacherProfile(userId);
  if (!teacher) return NextResponse.json({ error: "That teacher isn't available." }, { status: 404 });
  const viewer = await getCurrentUser();
  const courses = await listCourses({ viewerId: viewer?.id ?? null, teacherId: userId, take: 50 });
  return NextResponse.json({ teacher, courses: courses.items });
}
