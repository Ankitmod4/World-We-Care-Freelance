import type { Metadata } from "next";
import { HeroCategoriesClient } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Town Hero categories" };

export default async function HeroCategoriesPage() {
  await guardAdminPage();
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <HeroCategoriesClient />
    </div>
  );
}
