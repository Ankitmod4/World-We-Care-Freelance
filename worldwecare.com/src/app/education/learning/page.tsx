import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { myLearning } from "@/lib/courses";
import { learningHistory } from "@/lib/learning-progress";
import { EduFrame } from "@/components/site/edu-frame";
import { EduLearningClient } from "@/components/site/edu-learning-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("edu.learning.pageTitle", "My learning") };
}
export const dynamic = "force-dynamic";

/** The student's side: courses they (and their children) are enrolled in and their next classes. Signed in only. */
export default async function LearningPage({ searchParams }: { searchParams: Promise<{ learner?: string | string[] }> }) {
  const viewer = await getCurrentUser();
  if (!viewer) redirect(`/login?next=${encodeURIComponent("/education/learning")}`);
  const [data, history, sp] = await Promise.all([myLearning(viewer.id), learningHistory(viewer.id), searchParams]);
  // ?learner=self|<child id> opens the page filtered to one of the family (from /education/family).
  const learner = typeof sp.learner === "string" ? sp.learner : null;
  return (
    <EduFrame viewer={viewer}>
      <EduLearningClient
        courses={data.courses}
        upcoming={data.upcoming}
        recentMaterials={data.recentMaterials}
        history={history}
        initialLearner={learner}
      />
    </EduFrame>
  );
}
