import type { Metadata } from "next";
import { AdminPetitionsClient } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Petitions" };

export default async function AdminPetitionsPage() {
  await guardAdminPage();
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <AdminPetitionsClient />
    </div>
  );
}
