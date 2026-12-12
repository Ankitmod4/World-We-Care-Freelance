import type { Metadata } from "next";
import { listAdminLibraryThemes } from "@/lib/library-admin";
import { LibraryList } from "./list";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Library" };
export const dynamic = "force-dynamic";

export default async function AdminLibraryPage() {
  await guardAdminPage();
  return <LibraryList initial={await listAdminLibraryThemes()} />;
}
