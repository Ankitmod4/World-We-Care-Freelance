import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { getCourse } from "@/lib/courses";
import { teacherStatus } from "@/lib/teachers";
import { listPublicCourseCategories } from "@/lib/course-categories";
import { EduFrame } from "@/components/site/edu-frame";
import { EduTeachGate } from "@/components/site/edu-teach-client";
import { EduManageClient } from "@/components/site/edu-manage-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("edu.manage.pageTitle", "Manage course") };
}
export const dynamic = "force-dynamic";

/** The teacher's control room for one course: edit, review, classes and students. */
export default async function ManageCoursePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getCurrentUser();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/education/teach/${id}`)}`);
  const [status, item, categories] = await Promise.all([
    teacherStatus(viewer.id),
    getCourse(id, viewer.id),
    listPublicCourseCategories(),
  ]);
  if (!status.verified) {
    return (
      <EduFrame viewer={viewer}>
        <EduTeachGate />
      </EduFrame>
    );
  }
  if (!item || !item.me.isTeacher) notFound();

  return (
    <EduFrame viewer={viewer}>
      <EduManageClient item={item} categories={categories} worksWithChildren={status.worksWithChildren} />
    </EduFrame>
  );
}
