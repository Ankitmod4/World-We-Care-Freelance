import type { Metadata } from "next";
import { AdminChatCategoriesClient } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Chat categories" };

export default async function AdminChatCategoriesPage() {
  await guardAdminPage();
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <AdminChatCategoriesClient />
    </div>
  );
}
