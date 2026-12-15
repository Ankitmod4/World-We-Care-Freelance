import type { Metadata } from "next";
import { guardAdminPage } from "@/lib/admin-auth";
import { listAdminGroupCategories } from "@/lib/groups-admin";
import { GroupCategoriesClient } from "./client";

export const metadata: Metadata = { title: "Group categories" };
export const dynamic = "force-dynamic";

/**
 * /admin/groups/categories — what a group is about, picked when it's
 * created and browsed by in the app. Retiring hides one from the form
 * and the browse tiles; groups keep it. Delete is refused while any
 * group uses it.
 */
export default async function GroupCategoriesPage() {
  await guardAdminPage();
  return <GroupCategoriesClient initial={await listAdminGroupCategories()} />;
}
