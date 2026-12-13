import type { Metadata } from "next";
import { guardAdminPage } from "@/lib/admin-auth";
import { listAidAdmin } from "@/lib/aid-admin";
import { CavalryQueueClient } from "./client";
import { FILTER_TABS, SECTIONS, type FilterTab, type SectionKey } from "./constants";

export const metadata: Metadata = { title: "Cavalry" };
export const dynamic = "force-dynamic";

/**
 * /admin/cavalry — Rescue help requests and First Responders incident
 * reports. Opens on "Waiting" (held for a banned word), oldest first.
 * An admin only sees the sections their roles cover.
 *
 * The first page is read here so the queue is on screen at once; the
 * client takes over for tabs, the section filter, search and paging.
 */
export default async function CavalryAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; section?: string; q?: string; page?: string }>;
}) {
  const admin = await guardAdminPage();
  const sp = await searchParams;
  const wanted = (sp.filter ?? "").toUpperCase();
  const filter: FilterTab = (FILTER_TABS as readonly string[]).includes(wanted) ? (wanted as FilterTab) : "PENDING";
  const wantedSection = (sp.section ?? "").toUpperCase();
  const section: SectionKey | "" = (SECTIONS as readonly string[]).includes(wantedSection) ? (wantedSection as SectionKey) : "";
  const q = (sp.q ?? "").slice(0, 100);
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  const initial = await listAidAdmin(admin, { filter, section: section || undefined, q, page, perPage: 25 });
  return (
    <CavalryQueueClient
      initial={initial}
      initialFilters={{ filter, section: section && initial.sections.includes(section) ? section : "", q, page }}
    />
  );
}
