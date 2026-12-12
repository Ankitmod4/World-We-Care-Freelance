import type { Metadata } from "next";
import { TranslationSettingsClient } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Translation settings" };
export const dynamic = "force-dynamic";

export default async function AdminTranslationSettingsPage() {
  await guardAdminPage();
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <TranslationSettingsClient />
    </div>
  );
}
