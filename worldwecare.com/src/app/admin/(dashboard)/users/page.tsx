import type { Metadata } from "next";
import { UsersListClient } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Users" };

export default async function UsersListPage() {
  await guardAdminPage();
  return <UsersListClient />;
}
