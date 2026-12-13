import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { getMyTeacherProfile } from "@/lib/teachers";
import { EduFrame } from "@/components/site/edu-frame";
import { EduTeachGate, EduTeacherProfileForm } from "@/components/site/edu-teach-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("edu.profile.pageTitle", "My teacher profile") };
}
export const dynamic = "force-dynamic";

export default async function TeacherProfilePage() {
  const viewer = await getCurrentUser();
  if (!viewer) redirect(`/login?next=${encodeURIComponent("/education/teach/profile")}`);
  const mine = await getMyTeacherProfile(viewer.id);
  return (
    <EduFrame viewer={viewer}>
      {mine.verified ? <EduTeacherProfileForm initial={mine} teacherId={viewer.id} /> : <EduTeachGate />}
    </EduFrame>
  );
}
