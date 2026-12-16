import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { getTeacherProfile } from "@/lib/teachers";
import { listCourses } from "@/lib/courses";
import { EduFrame } from "@/components/site/edu-frame";
import { EduTeacherProfileClient } from "@/components/site/edu-teachers-client";
import { EduComplaintButton } from "@/components/site/edu-complaint-button";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("edu.teacher.pageTitle", "Teacher") };
}
export const dynamic = "force-dynamic";

/** A teacher's public profile and their published courses. 404 unless a verified teacher. */
export default async function TeacherPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const viewer = await getCurrentUser();
  const teacher = await getTeacherProfile(userId);
  if (!teacher) notFound();
  const courses = await listCourses({ viewerId: viewer?.id ?? null, teacherId: userId, take: 50 });

  return (
    <EduFrame viewer={viewer} narrow>
      <EduTeacherProfileClient teacher={teacher} courses={courses.items} isMe={viewer?.id === teacher.userId} />
      {viewer?.id !== teacher.userId && <EduComplaintButton kind="TEACHER" targetId={teacher.userId} name={teacher.name} signedIn={!!viewer} />}
    </EduFrame>
  );
}
