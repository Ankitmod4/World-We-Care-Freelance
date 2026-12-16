import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { getCourse } from "@/lib/courses";
import { EduFrame } from "@/components/site/edu-frame";
import { EduCourseClient } from "@/components/site/edu-course-client";
import { EduComplaintButton } from "@/components/site/edu-complaint-button";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("edu.course.pageTitle", "Course") };
}
export const dynamic = "force-dynamic";

/**
 * One course: where COURSE_UPDATE notifications point. The same rule
 * as GET /api/user/education/courses/[id]: published ones are public,
 * anything else is its teacher's (and enrolled students', once
 * archived); everyone else gets the 404.
 */
export default async function CoursePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ paid?: string | string[] }>;
}) {
  const { slug } = await params;
  // ?paid=1: Stripe sent a buyer back. The webhook enrols them, which can take a few seconds.
  const { paid } = await searchParams;
  const viewer = await getCurrentUser();
  const item = await getCourse(decodeURIComponent(slug), viewer?.id ?? null);
  if (!item) notFound();

  return (
    <EduFrame viewer={viewer} narrow>
      <EduCourseClient item={item} signedIn={!!viewer} justPaid={paid === "1"} />
      {!item.me.isTeacher && <EduComplaintButton kind="COURSE" targetId={item.id} name={item.title} signedIn={!!viewer} />}
    </EduFrame>
  );
}
