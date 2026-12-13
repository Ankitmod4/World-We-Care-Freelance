import type { Metadata } from "next";
import { guardAdminPage } from "@/lib/admin-auth";
import { AuditLogClient } from "./client";

export const metadata: Metadata = { title: "Audit log" };

export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<{ targetUserId?: string; q?: string }>;
}) {
  await guardAdminPage();
  const sp = await searchParams;
  // ?targetUserId= comes from "See their audit history" on a member's page.
  return (
    <AuditLogClient
      initialTargetUserId={typeof sp.targetUserId === "string" ? sp.targetUserId : ""}
      initialQ={typeof sp.q === "string" ? sp.q : ""}
    />
  );
}
