import type { Metadata } from "next";
import { AdminsListClient } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Admins" };

export default async function AdminsPage() {
  await guardAdminPage();
  return <AdminsListClient />;
}
