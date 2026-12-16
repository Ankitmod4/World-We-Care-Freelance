import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { guardAdminPage } from "@/lib/admin-auth";
import { getTeacherProfileReview } from "@/lib/teacher-profile-review";
import { EducationError } from "@/lib/teachers";
import { TeacherReviewClient } from "./client";

export const metadata: Metadata = { title: "Teacher" };
export const dynamic = "force-dynamic";

/**
 * /admin/education/teachers/[userId] — one teacher for the Education
 * team: their public profile as it is now, any change waiting for a
 * look (before and after), their verification and courses, and the
 * review history. Teacher complaints link here.
 */
export default async function TeacherReviewPage({ params }: { params: Promise<{ userId: string }> }) {
  await guardAdminPage();
  const { userId } = await params;
  try {
    return <TeacherReviewClient initial={await getTeacherProfileReview(userId)} />;
  } catch (err) {
    if (err instanceof EducationError && err.status === 404) notFound();
    throw err;
  }
}
