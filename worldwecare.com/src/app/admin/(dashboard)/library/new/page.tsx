import type { Metadata } from "next";
import { LibraryForm } from "../form";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "New theme" };

export default async function NewLibraryThemePage() {
  await guardAdminPage();
  return <LibraryForm />;
}
