import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { getCourse } from "@/lib/courses";
import { listAssignments, type AssignmentsResult } from "@/lib/course-assignments";
import { EducationError } from "@/lib/teachers";
import { EduFrame } from "@/components/site/edu-frame";
import { EduMembersOnly } from "@/components/site/edu-classroom-client";
import { EduAssignmentsClient } from "@/components/site/edu-assignments-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("edu.assign.pageTitle", "Assignments and quizzes") };
}
export const dynamic = "force-dynamic";

/**
 * A course's assignments and quizzes (part 8): where "New assignment"
 * and "Your work has feedback" notifications point. The teacher and
 * accounts with an active enrolment; the teacher also gets the classes,
 * to attach an assignment to one.
 */
export default async function AssignmentsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug: raw } = await params;
  const slug = decodeURIComponent(raw);
  const viewer = await getCurrentUser();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/education/courses/${slug}/assignments`)}`);

  let data: AssignmentsResult | null = null;
  try {
    data = await listAssignments(slug, viewer.id);
  } catch (err) {
    if (err instanceof EducationError && err.status === 404) notFound();
    if (!(err instanceof EducationError && err.status === 403)) throw err;
  }
  if (!data) {
    return (
      <EduFrame viewer={viewer} narrow>
        <EduMembersOnly slug={slug} what="assignments" />
      </EduFrame>
    );
  }
  const sessions =
    data.role === "teacher"
      ? ((await getCourse(data.course.id, viewer.id))?.sessions ?? [])
          .filter((s) => s.status !== "CANCELLED")
          .map((s) => ({ id: s.id, title: s.title, startsAt: s.startsAt }))
      : [];
  return (
    <EduFrame viewer={viewer} narrow>
      <EduAssignmentsClient initial={data} sessions={sessions} />
    </EduFrame>
  );
}
