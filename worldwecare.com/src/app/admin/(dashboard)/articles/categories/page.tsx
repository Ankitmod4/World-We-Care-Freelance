import type { Metadata } from "next";
import { AdminArticleCategoriesClient } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Article categories" };

export default async function AdminArticleCategoriesPage() {
  await guardAdminPage();
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <AdminArticleCategoriesClient />
    </div>
  );
}
