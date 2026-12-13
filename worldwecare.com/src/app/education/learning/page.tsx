import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { myLearning } from "@/lib/courses";
import { EduFrame } from "@/components/site/edu-frame";
import { EduLearningClient } from "@/components/site/edu-learning-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("edu.learning.pageTitle", "My learning") };
}
export const dynamic = "force-dynamic";

/** The student's side: courses they're enrolled in and their next classes. Signed in only. */
export default async function LearningPage() {
  const viewer = await getCurrentUser();
  if (!viewer) redirect(`/login?next=${encodeURIComponent("/education/learning")}`);
  const data = await myLearning(viewer.id);
  return (
    <EduFrame viewer={viewer}>
      <EduLearningClient courses={data.courses} upcoming={data.upcoming} />
    </EduFrame>
  );
}
