import type { Metadata } from "next";
import { BannedWordsClient } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Banned words" };

export default async function BannedWordsPage() {
  await guardAdminPage();
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <BannedWordsClient />
    </div>
  );
}
