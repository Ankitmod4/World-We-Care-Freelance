import type { Metadata } from "next";
import { guardAdminPage } from "@/lib/admin-auth";
import { AuditLogClient } from "./client";

export const metadata: Metadata = { title: "Audit log" };

export default async function AuditLogPage() {
  await guardAdminPage();
  return <AuditLogClient />;
}
