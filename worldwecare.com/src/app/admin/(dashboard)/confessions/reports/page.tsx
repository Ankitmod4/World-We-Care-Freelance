import type { Metadata } from "next";
import { guardAdminPage } from "@/lib/admin-auth";
import { listConfessionReports } from "@/lib/confession-reports";
import { REPORT_TABS, type ReportTab } from "../constants";
import { ConfessionReportsClient } from "./client";

export const metadata: Metadata = { title: "Confession reports" };
export const dynamic = "force-dynamic";

/**
 * /admin/confessions/reports — the Confession Wall's own report queue
 * (confessions and their comments). Open ones oldest first. Not the
 * shared "Other reports" queue, which needs community-moderation rights.
 */
export default async function ConfessionReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  await guardAdminPage();
  const sp = await searchParams;
  const wanted = (sp.status ?? "").toUpperCase();
  const status: ReportTab = (REPORT_TABS as readonly string[]).includes(wanted) ? (wanted as ReportTab) : "OPEN";
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const initial = await listConfessionReports({ status, page, perPage: 25 });
  return <ConfessionReportsClient initial={initial} initialFilters={{ status, page }} />;
}
