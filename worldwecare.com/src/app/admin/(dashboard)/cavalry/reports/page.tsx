import type { Metadata } from "next";
import { guardAdminPage } from "@/lib/admin-auth";
import { listAidReports } from "@/lib/aid-admin";
import { REPORT_TABS, type ReportTab } from "../constants";
import { CavalryReportsClient } from "./client";

export const metadata: Metadata = { title: "Cavalry reports" };
export const dynamic = "force-dynamic";

/**
 * /admin/cavalry/reports — reports on help requests and incident
 * reports, in the sections this admin moderates. Open ones oldest
 * first.
 */
export default async function CavalryReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  const admin = await guardAdminPage();
  const sp = await searchParams;
  const wanted = (sp.status ?? "").toUpperCase();
  const status: ReportTab = (REPORT_TABS as readonly string[]).includes(wanted) ? (wanted as ReportTab) : "OPEN";
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const initial = await listAidReports(admin, { status, page, perPage: 25 });
  return <CavalryReportsClient initial={initial} initialFilters={{ status, page }} />;
}
