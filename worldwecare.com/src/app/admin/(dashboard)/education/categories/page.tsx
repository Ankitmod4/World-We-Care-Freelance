import type { Metadata } from "next";
import { guardAdminPage } from "@/lib/admin-auth";
import { listAdminCourseCategories } from "@/lib/course-categories";
import { CourseCategoriesClient } from "./client";

export const metadata: Metadata = { title: "Course categories" };
export const dynamic = "force-dynamic";

/**
 * /admin/education/categories — the subjects courses are filed under
 * and the catalogue is browsed by. Retiring hides one from the
 * catalogue and the course form; courses keep it. Delete is refused
 * while any course uses it.
 */
export default async function CourseCategoriesPage() {
  await guardAdminPage();
  const initial = await listAdminCourseCategories();
  return <CourseCategoriesClient initial={initial} />;
}
