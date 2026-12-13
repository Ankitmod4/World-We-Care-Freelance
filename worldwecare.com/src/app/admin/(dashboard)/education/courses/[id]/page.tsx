import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { guardAdminPage } from "@/lib/admin-auth";
import { getCourseAdmin } from "@/lib/courses-admin";
import { EducationError } from "@/lib/teachers";
import { CourseDetailClient } from "./client";

export const metadata: Metadata = { title: "Course review" };
export const dynamic = "force-dynamic";

/**
 * /admin/education/courses/[id] — one course for the reviewer: the
 * cover, summary and description, the teacher and their verification,
 * the classes, enrolments, history and the decision. 404 when it
 * doesn't exist.
 */
export default async function CourseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await guardAdminPage();
  const { id } = await params;
  try {
    const detail = await getCourseAdmin(id);
    return <CourseDetailClient initial={detail} />;
  } catch (err) {
    if (err instanceof EducationError && err.status === 404) notFound();
    throw err;
  }
}
