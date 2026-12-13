/**
 * GET /api/user/education — the Education home: subject categories, newest courses, classes
 * starting soon, and what the viewer is (teacher? may teach children?). Public.
 */
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/user-auth";
import { listPublicCourseCategories } from "@/lib/course-categories";
import { listCourses } from "@/lib/courses";
import { teacherStatus, VERIFIED_TEACHER } from "@/lib/teachers";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const viewer = await getCurrentUser();
  const viewerId = viewer?.id ?? null;
  const [categories, newest, soon, teacherCount, status, enrolled] = await Promise.all([
    listPublicCourseCategories(),
    listCourses({ viewerId, sort: "new", take: 8 }),
    listCourses({ viewerId, sort: "soon", take: 8 }),
    prisma.user.count({ where: VERIFIED_TEACHER }),
    viewerId ? teacherStatus(viewerId) : Promise.resolve({ verified: false, worksWithChildren: false }),
    viewerId ? prisma.courseEnrollment.count({ where: { studentId: viewerId, status: "ACTIVE" } }) : Promise.resolve(0),
  ]);
  return NextResponse.json({
    categories,
    newest: newest.items,
    startingSoon: soon.items,
    teacherCount,
    me: { signedIn: !!viewerId, isTeacher: status.verified, worksWithChildren: status.worksWithChildren, enrolledCount: enrolled },
  });
}
