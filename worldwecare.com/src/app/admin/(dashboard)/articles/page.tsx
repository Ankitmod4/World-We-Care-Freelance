import type { Metadata } from "next";
import { AdminArticlesClient } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Articles" };

export default async function AdminArticlesPage() {
  await guardAdminPage();
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <AdminArticlesClient />
    </div>
  );
}
