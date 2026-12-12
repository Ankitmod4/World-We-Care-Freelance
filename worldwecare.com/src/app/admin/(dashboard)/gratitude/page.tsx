import type { Metadata } from "next";
import { GratitudeAdminClient } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Gratitude wall" };

export default async function GratitudeAdminPage() {
  await guardAdminPage();
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <GratitudeAdminClient />
    </div>
  );
}
