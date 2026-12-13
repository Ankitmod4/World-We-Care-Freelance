import type { Metadata } from "next";
import { guardAdminPage } from "@/lib/admin-auth";
import { listTicketsAdmin } from "@/lib/support";
import { SupportQueueClient } from "./client";
import { FILTER_TABS, KINDS, type AssignedKey, type FilterTab, type KindKey } from "./constants";

export const metadata: Metadata = { title: "Support" };
export const dynamic = "force-dynamic";

/**
 * /admin/support — support tickets, complaints, payment disputes and
 * appeals. Opens on "Needs work", most urgent first. Support admins
 * (support.manage) see every ticket; Finance admins (finance.donations)
 * see payment disputes only.
 *
 * The first page is read here so the queue is on screen at once; the
 * client takes over for tabs, filters, search and paging.
 */
export default async function SupportAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; kind?: string; assigned?: string; q?: string; page?: string }>;
}) {
  const admin = await guardAdminPage();
  const sp = await searchParams;
  const wanted = (sp.filter ?? "").toUpperCase();
  const filter: FilterTab = (FILTER_TABS as readonly string[]).includes(wanted) ? (wanted as FilterTab) : "ACTIVE";
  const wantedKind = (sp.kind ?? "").toUpperCase();
  const kind: KindKey | "" = (KINDS as readonly string[]).includes(wantedKind) ? (wantedKind as KindKey) : "";
  const assigned: AssignedKey = sp.assigned === "me" || sp.assigned === "none" ? sp.assigned : "";
  const q = (sp.q ?? "").slice(0, 100);
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  const initial = await listTicketsAdmin(admin, { filter, kind: kind || undefined, assigned: assigned || undefined, q, page, perPage: 25 });
  return <SupportQueueClient initial={initial} initialFilters={{ filter, kind, assigned, q, page }} />;
}
