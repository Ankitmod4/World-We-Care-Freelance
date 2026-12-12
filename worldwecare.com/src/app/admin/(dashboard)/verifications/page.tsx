import type { Metadata } from "next";
import { guardAdminPage } from "@/lib/admin-auth";
import { listVerificationsAdmin } from "@/lib/verifications";
import { VerificationsClient } from "./client";
import { STATUS_TABS, type StatusTab } from "./constants";

export const metadata: Metadata = { title: "Verifications" };
export const dynamic = "force-dynamic";

/**
 * /admin/verifications — the queue of verification applications
 * (first responders, teachers, rescue organisations), in the kinds the
 * admin's roles cover. Opens on "Under review", oldest first.
 *
 * The first page is read here so the queue is on screen at once; the
 * client takes over for tabs, filters, search and paging.
 */
export default async function VerificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; kind?: string; q?: string; page?: string }>;
}) {
  const admin = await guardAdminPage();
  const sp = await searchParams;
  const wanted = (sp.status ?? "").toUpperCase();
  const status: StatusTab = (STATUS_TABS as readonly string[]).includes(wanted) ? (wanted as StatusTab) : "SUBMITTED";
  const q = (sp.q ?? "").slice(0, 100);
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const initial = await listVerificationsAdmin(admin, {
    kind: sp.kind?.toUpperCase() || null,
    status,
    search: q,
    page,
    perPage: 25,
  });
  // A kind the admin can't review is ignored by the list; don't keep it in the filter either.
  const kind = initial.kinds.find((k) => k === sp.kind?.toUpperCase()) ?? "";

  return <VerificationsClient initial={initial} initialFilters={{ status, kind, q, page }} />;
}
