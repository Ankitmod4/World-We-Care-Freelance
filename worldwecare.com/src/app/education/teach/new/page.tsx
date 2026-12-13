import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { getMyTeacherProfile } from "@/lib/teachers";
import { listPublicCourseCategories } from "@/lib/course-categories";
import { EduFrame } from "@/components/site/edu-frame";
import { EduTeachGate } from "@/components/site/edu-teach-client";
import { EduCourseForm } from "@/components/site/edu-course-form";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("edu.form.newPageTitle", "New course") };
}
export const dynamic = "force-dynamic";

/** A new course (saved as a draft). Verified teachers only. */
export default async function NewCoursePage() {
  const viewer = await getCurrentUser();
  if (!viewer) redirect(`/login?next=${encodeURIComponent("/education/teach/new")}`);
  const [mine, categories] = await Promise.all([getMyTeacherProfile(viewer.id), listPublicCourseCategories()]);
  return (
    <EduFrame viewer={viewer}>
      {mine.verified ? (
        <EduCourseForm
          categories={categories}
          worksWithChildren={mine.worksWithChildren}
          defaultTimezone={mine.profile.timezone}
          edit={null}
        />
      ) : (
        <EduTeachGate />
      )}
    </EduFrame>
  );
}
