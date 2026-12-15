import type { Metadata } from "next";
import type { GroupStatus } from "@prisma/client";
import { guardAdminPage } from "@/lib/admin-auth";
import { listAdminGroups, selectableGroupCategories } from "@/lib/groups-admin";
import { AdminGroupsClient } from "./client";

export const metadata: Metadata = { title: "Groups" };
export const dynamic = "force-dynamic";

const STATUSES = ["PENDING", "APPROVED", "REJECTED", "REMOVED", "ALL"] as const;

/**
 * /admin/groups — new groups wait here for review (lib/groups.ts, rule 1),
 * and live ones can be taken down. "Waiting" is the default view: it's
 * the list somebody is waiting on. The "a group is waiting" notice links
 * here with ?status=PENDING.
 */
export default async function AdminGroupsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await guardAdminPage();
  const sp = await searchParams;
  const status = (STATUSES as readonly string[]).includes(sp.status ?? "") ? (sp.status as GroupStatus | "ALL") : "PENDING";
  const [initial, categories] = await Promise.all([listAdminGroups({ status }), selectableGroupCategories()]);
  return <AdminGroupsClient initialStatus={status} initial={initial} categories={categories} />;
}
