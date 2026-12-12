import type { Metadata } from "next";
import { LibraryForm } from "../form";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Edit theme" };

export default async function EditLibraryThemePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await guardAdminPage();
  const { id } = await params;
  return <LibraryForm themeId={id} />;
}
