import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { listMySubmissions } from "@/lib/submissions";
import { SubmissionsClient } from "@/components/site/submissions-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("submissions.title", "My submissions") };
}

export default async function SubmissionsPage() {
  const viewer = await getCurrentUser();
  if (!viewer) redirect("/login?next=/submissions");
  return <SubmissionsClient viewer={viewer} submissions={await listMySubmissions(viewer.id)} />;
}
