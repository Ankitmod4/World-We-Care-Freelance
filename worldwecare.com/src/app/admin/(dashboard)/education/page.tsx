import type { Metadata } from "next";
import { guardAdminPage } from "@/lib/admin-auth";
import { listCoursesAdmin } from "@/lib/courses-admin";
import { EducationQueueClient } from "./client";
import { FILTER_TABS, type FilterTab } from "./constants";

export const metadata: Metadata = { title: "Education" };
export const dynamic = "force-dynamic";

/**
 * /admin/education — the course review queue. Every new course is
 * reviewed before it is published. Opens on "Waiting for review",
 * oldest submission first.
 *
 * The first page is read here so the queue is on screen at once; the
 * client takes over for tabs, search and paging.
 */
export default async function EducationAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; q?: string; page?: string }>;
}) {
  await guardAdminPage();
  const sp = await searchParams;
  const wanted = (sp.filter ?? "").toUpperCase();
  const filter: FilterTab = (FILTER_TABS as readonly string[]).includes(wanted) ? (wanted as FilterTab) : "PENDING";
  const q = (sp.q ?? "").slice(0, 100);
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  const initial = await listCoursesAdmin({ filter, q, page, perPage: 25 });
  return <EducationQueueClient initial={initial} initialFilters={{ filter, q, page }} />;
}
