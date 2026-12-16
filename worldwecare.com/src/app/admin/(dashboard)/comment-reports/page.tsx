import type { Metadata } from "next";
import { Suspense } from "react";
import { OtherReportsClient } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Other reports" };

export default async function OtherReportsPage() {
  await guardAdminPage();
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <Suspense>
        <OtherReportsClient />
      </Suspense>
    </div>
  );
}
