import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/user-auth";
import { listPublicCourseCategories } from "@/lib/course-categories";
import { EduFrame } from "@/components/site/edu-frame";
import { EduCatalogueClient, type EduCatalogueFilters } from "@/components/site/edu-catalogue-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("edu.cat.pageTitle", "Courses") };
}
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

/** The catalogue. Public; filtering and paging happen in GET /api/user/education/courses. */
export default async function CoursesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const [viewer, categories] = await Promise.all([getCurrentUser(), listPublicCourseCategories()]);
  const sort = one(sp.sort);
  const initial: EduCatalogueFilters = {
    category: one(sp.category),
    level: one(sp.level),
    audience: one(sp.audience),
    language: one(sp.language).slice(0, 40),
    q: one(sp.q).slice(0, 100),
    sort: sort === "soon" || sort === "popular" || sort === "rating" ? sort : "new",
    format: one(sp.format) === "one-to-one" || one(sp.format) === "group" ? (one(sp.format) as "one-to-one" | "group") : "",
    free: one(sp.free) === "1",
  };

  return (
    <EduFrame viewer={viewer}>
      <EduCatalogueClient categories={categories} initial={initial} />
    </EduFrame>
  );
}
