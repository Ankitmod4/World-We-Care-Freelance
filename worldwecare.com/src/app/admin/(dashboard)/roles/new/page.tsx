import type { Metadata } from "next";
import { guardAdminPage } from "@/lib/admin-auth";
import { RoleEditor } from "../role-editor";

export const metadata: Metadata = { title: "New role" };

export default async function NewRolePage() {
  await guardAdminPage();
  return <RoleEditor />;
}
