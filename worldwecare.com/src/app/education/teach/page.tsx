import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { listMyCourses } from "@/lib/courses";
import { teacherStatus } from "@/lib/teachers";
import { EduFrame } from "@/components/site/edu-frame";
import { EduTeachClient, EduTeachGate } from "@/components/site/edu-teach-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("edu.teach.pageTitle", "My teaching") };
}
export const dynamic = "force-dynamic";

/** The teacher's own courses, any status. Signed in; anyone not verified gets the call to action. */
export default async function TeachPage() {
  const viewer = await getCurrentUser();
  if (!viewer) redirect(`/login?next=${encodeURIComponent("/education/teach")}`);
  const status = await teacherStatus(viewer.id);
  if (!status.verified) {
    return (
      <EduFrame viewer={viewer}>
        <EduTeachGate />
      </EduFrame>
    );
  }
  const courses = await listMyCourses(viewer.id);
  return (
    <EduFrame viewer={viewer}>
      <EduTeachClient courses={courses} worksWithChildren={status.worksWithChildren} teacherId={viewer.id} />
    </EduFrame>
  );
}
