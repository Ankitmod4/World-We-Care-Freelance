import type { Metadata } from "next";
import { TranslationsClient } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Translations" };
export const dynamic = "force-dynamic";

export default async function AdminTranslationsPage() {
  await guardAdminPage();
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <TranslationsClient />
    </div>
  );
}
