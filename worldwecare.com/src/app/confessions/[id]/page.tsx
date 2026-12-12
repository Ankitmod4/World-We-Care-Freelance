import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { getHiddenIds } from "@/lib/blocks";
import { confessionsBlocked, getConfession } from "@/lib/confessions";
import { listPublicCategories } from "@/lib/post-categories";
import { ConfessionDetailClient } from "@/components/site/confession-detail-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("confess.pageTitle", "Confessions"),
  };
}

/**
 * Where a confession's notifications point. The same rule as
 * GET /api/user/confessions/[id]: a live one, or your own at any
 * status; anything else is a 404, never a 403, which would confirm
 * that it exists.
 */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getCurrentUser();
  if (!viewer) redirect(`/login?next=/confessions/${encodeURIComponent(id)}`);

  const blocked = await getHiddenIds(viewer.id);
  const item = await getConfession(id, viewer.id, blocked);
  if (!item) notFound();

  const [categories, barred] = await Promise.all([
    // Only your own can be edited, so only then is the list needed.
    item.isOwn ? listPublicCategories("confession") : Promise.resolve([]),
    confessionsBlocked(viewer.id),
  ]);

  return (
    <ConfessionDetailClient
      viewer={viewer}
      item={item}
      categories={categories}
      canPost={!barred}
    />
  );
}
