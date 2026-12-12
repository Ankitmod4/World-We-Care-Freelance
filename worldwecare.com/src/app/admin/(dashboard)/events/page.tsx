import type { Metadata } from "next";
import { AdminEventsClient } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Events" };

export default async function AdminEventsPage() {
  await guardAdminPage();
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <AdminEventsClient />
    </div>
  );
}
