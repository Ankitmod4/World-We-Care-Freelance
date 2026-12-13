import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/user-auth";
import { EduFrame } from "@/components/site/edu-frame";
import { EduTeachersClient } from "@/components/site/edu-teachers-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("edu.teachers.pageTitle", "Teachers") };
}
export const dynamic = "force-dynamic";

/** The teachers directory. Public; search and paging in GET /api/user/education/teachers. */
export default async function TeachersPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams;
  const viewer = await getCurrentUser();
  return (
    <EduFrame viewer={viewer}>
      <EduTeachersClient initialQ={typeof q === "string" ? q.slice(0, 100) : ""} />
    </EduFrame>
  );
}
