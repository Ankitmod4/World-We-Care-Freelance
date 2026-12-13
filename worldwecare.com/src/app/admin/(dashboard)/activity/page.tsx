import type { Metadata } from "next";
import { guardAdminPage } from "@/lib/admin-auth";
import { ActivityClient, type StatusTab } from "./client";

export const metadata: Metadata = { title: "Unusual activity" };
export const dynamic = "force-dynamic";

/**
 * /admin/activity — members whose recent activity looks unusual
 * (src/lib/activity-monitor.ts). Needs members.manage (the page rule
 * in src/lib/admin-permissions.ts). Nothing happens to a member
 * automatically: the team looks and acts from the member's page.
 */
export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  await guardAdminPage();
  const sp = await searchParams;
  const wanted = (sp.status ?? "").toUpperCase();
  const status: StatusTab = wanted === "REVIEWED" || wanted === "ALL" ? wanted : "OPEN";
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <ActivityClient initialStatus={status} initialPage={page} />
    </div>
  );
}
