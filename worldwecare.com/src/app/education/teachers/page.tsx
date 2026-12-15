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

/** The teachers directory. Public; search, filters (subject, country, language, children) and paging in GET /api/user/education/teachers. */
export default async function TeachersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const one = (k: string, max: number) => (typeof sp[k] === "string" ? (sp[k] as string).slice(0, max) : "");
  const viewer = await getCurrentUser();
  return (
    <EduFrame viewer={viewer}>
      <EduTeachersClient
        initialQ={one("q", 100)}
        initialFilters={{
          subject: one("subject", 60),
          country: one("country", 2).toUpperCase(),
          language: one("language", 40),
          children: sp.children === "1",
        }}
      />
    </EduFrame>
  );
}
