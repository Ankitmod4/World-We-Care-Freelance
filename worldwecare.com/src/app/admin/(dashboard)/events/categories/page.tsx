import type { Metadata } from "next";
import { AdminEventCategoriesClient } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Event categories" };

export default async function AdminEventCategoriesPage() {
  await guardAdminPage();
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <AdminEventCategoriesClient />
    </div>
  );
}
