import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { getCourse } from "@/lib/courses";
import { listMaterials, type CourseMaterialsResult } from "@/lib/course-materials";
import { EducationError } from "@/lib/teachers";
import { EduFrame } from "@/components/site/edu-frame";
import { getT } from "@/lib/i18n";
import { EduMaterialsClient, EduMaterialsDenied } from "./materials-client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("edu.materials.pageTitle", "Learning material") };
}
export const dynamic = "force-dynamic";

/**
 * A course's learning material: where "New material" notifications
 * point. The same rule as GET /api/user/education/courses/[id]/materials:
 * the teacher and accounts with an active enrolment; everyone else
 * signed in gets the "for the teacher and enrolled students" note.
 * The teacher also gets the classes, to attach material to one.
 */
export default async function CourseMaterialsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug: raw } = await params;
  const slug = decodeURIComponent(raw);
  const viewer = await getCurrentUser();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/education/courses/${slug}/materials`)}`);

  let data: CourseMaterialsResult | null = null;
  try {
    data = await listMaterials(slug, viewer.id);
  } catch (err) {
    if (err instanceof EducationError && err.status === 404) notFound();
    if (!(err instanceof EducationError && err.status === 403)) throw err;
  }

  if (!data) {
    return (
      <EduFrame viewer={viewer} narrow>
        <EduMaterialsDenied slug={slug} />
      </EduFrame>
    );
  }

  const sessions = data.canManage ? ((await getCourse(data.course.id, viewer.id))?.sessions ?? []) : [];

  return (
    <EduFrame viewer={viewer} narrow>
      <EduMaterialsClient initial={data} sessions={sessions} />
    </EduFrame>
  );
}
