import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/user-auth";
import { listPublicCourseCategories } from "@/lib/course-categories";
import { listCourses } from "@/lib/courses";
import { teacherStatus, VERIFIED_TEACHER } from "@/lib/teachers";
import { prisma } from "@/lib/db";
import { EduFrame } from "@/components/site/edu-frame";
import { EduHomeClient } from "@/components/site/edu-home-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("edu.home.pageTitle", "Education") };
}
export const dynamic = "force-dynamic";

/**
 * The Education home. Public, like the catalogue: the same data as
 * GET /api/user/education, read here so it is in the first paint.
 */
export default async function EducationPage() {
  const viewer = await getCurrentUser();
  const viewerId = viewer?.id ?? null;
  const [categories, newest, soon, teacherCount, status, enrolledCount] = await Promise.all([
    listPublicCourseCategories(),
    listCourses({ viewerId, sort: "new", take: 6 }),
    listCourses({ viewerId, sort: "soon", take: 6 }),
    prisma.user.count({ where: VERIFIED_TEACHER }),
    viewerId ? teacherStatus(viewerId) : Promise.resolve({ verified: false, worksWithChildren: false }),
    // Courses, not enrolments: a course the member and a child are both in counts once.
    viewerId
      ? prisma.courseEnrollment
          .findMany({ where: { studentId: viewerId, status: "ACTIVE" }, distinct: ["courseId"], select: { courseId: true } })
          .then((rows) => rows.length)
      : Promise.resolve(0),
  ]);

  return (
    <EduFrame viewer={viewer}>
      <EduHomeClient
        data={{
          categories,
          newest: newest.items,
          startingSoon: soon.items,
          teacherCount,
          me: { signedIn: !!viewerId, isTeacher: status.verified, worksWithChildren: status.worksWithChildren, enrolledCount },
        }}
      />
    </EduFrame>
  );
}
