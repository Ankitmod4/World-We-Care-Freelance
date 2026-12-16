import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { getLesson, type LessonDetail } from "@/lib/course-curriculum";
import { EducationError } from "@/lib/teachers";
import { EduFrame } from "@/components/site/edu-frame";
import { EduLessonClient, EduLessonDenied } from "@/components/site/edu-lesson-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("edu.lesson.pageTitle", "Lesson") };
}
export const dynamic = "force-dynamic";

/**
 * One lesson of a course's curriculum (lib/course-curriculum): its text,
 * its video or other material, and "Mark as done". The same rule as
 * GET …/curriculum/lessons/[lessonId]: the teacher and accounts with an
 * active enrolment; anyone else signed in gets the "enrol first" note.
 */
export default async function LessonPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; lessonId: string }>;
  searchParams: Promise<{ learner?: string | string[] }>;
}) {
  const { slug: raw, lessonId } = await params;
  const { learner } = await searchParams;
  const slug = decodeURIComponent(raw);
  const viewer = await getCurrentUser();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/education/courses/${slug}/lessons/${lessonId}`)}`);

  let data: LessonDetail | null = null;
  try {
    data = await getLesson(slug, lessonId, viewer.id, typeof learner === "string" ? learner : null);
  } catch (err) {
    if (err instanceof EducationError && err.status === 404) notFound();
    if (!(err instanceof EducationError && err.status === 403)) throw err;
  }

  return (
    <EduFrame viewer={viewer} narrow>
      {data ? <EduLessonClient initial={data} /> : <EduLessonDenied slug={slug} />}
    </EduFrame>
  );
}
