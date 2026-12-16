import type { Metadata } from "next";
import { guardAdminPage } from "@/lib/admin-auth";
import { listTeacherProfileChanges } from "@/lib/teacher-profile-review";
import { TeacherChangesClient } from "./client";

export const metadata: Metadata = { title: "Teacher profile changes" };
export const dynamic = "force-dynamic";

/**
 * /admin/education/teachers — verified teachers' profile edits the
 * Education team hasn't looked at yet, oldest first. The edits are
 * already live; each card shows what changed, before and after, with
 * "Looks fine" and "Put it back".
 */
export default async function TeacherChangesPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await guardAdminPage();
  const page = Math.max(1, Number.parseInt((await searchParams).page ?? "1", 10) || 1);
  const initial = await listTeacherProfileChanges({ page, perPage: 20 });
  return <TeacherChangesClient initial={initial} />;
}
