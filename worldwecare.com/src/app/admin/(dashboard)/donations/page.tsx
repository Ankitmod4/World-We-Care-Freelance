import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminDonationsClient } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Donations" };
export const dynamic = "force-dynamic";

export default async function AdminDonationsPage() {
  await guardAdminPage();
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <Suspense>
        <AdminDonationsClient />
      </Suspense>
    </div>
  );
}
