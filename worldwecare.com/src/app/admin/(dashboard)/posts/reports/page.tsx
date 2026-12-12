import type { Metadata } from "next";
import { ReportsClient } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Reports queue" };

export default async function ReportsPage() {
  await guardAdminPage();
  return <ReportsClient />;
}
