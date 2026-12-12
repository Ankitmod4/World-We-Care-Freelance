import type { Metadata } from "next";
import { guardAdminPage } from "@/lib/admin-auth";
import { getConfessionSettings, listConfessionsAdmin } from "@/lib/confessions-admin";
import { categoryIdForSlug, listCategories } from "@/lib/post-categories";
import { ConfessionsQueueClient } from "./client";
import { STATUS_TABS, type StatusTab } from "./constants";

export const metadata: Metadata = { title: "Confessions" };
export const dynamic = "force-dynamic";

/**
 * /admin/confessions — the Confession Wall's moderation queue. Opens
 * on "Waiting", oldest first. Anonymous authors are never in it.
 *
 * The first page is read here so the queue is on screen at once; the
 * client takes over for tabs, the category filter, search and paging.
 */
export default async function ConfessionsAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; category?: string; q?: string; page?: string }>;
}) {
  await guardAdminPage();
  const sp = await searchParams;
  const wanted = (sp.status ?? "").toUpperCase();
  const status: StatusTab = (STATUS_TABS as readonly string[]).includes(wanted) ? (wanted as StatusTab) : "PENDING";
  const q = (sp.q ?? "").slice(0, 100);
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const categoryId = await categoryIdForSlug("confession", sp.category);

  const [initial, categories, settings] = await Promise.all([
    listConfessionsAdmin({ status, q, categoryId, page, perPage: 25 }),
    listCategories("confession"),
    getConfessionSettings(),
  ]);

  return (
    <ConfessionsQueueClient
      initial={initial}
      initialFilters={{ status, category: categoryId ? sp.category ?? "" : "", q, page }}
      categories={categories.map((c) => ({ slug: c.slug, name: c.name, emoji: c.emoji, isActive: c.isActive }))}
      initialSettings={settings}
    />
  );
}
