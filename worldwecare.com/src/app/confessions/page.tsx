import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { listCategoryTiles } from "@/lib/post-categories";
import { confessionsBlocked, REQUIRE_APPROVAL_KEY } from "@/lib/confessions";
import { getSetting } from "@/lib/settings";
import { ConfessionsClient } from "@/components/site/confessions-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("confess.pageTitle", "Confessions"),
  };
}

export default async function ConfessionsPage() {
  const viewer = await getCurrentUser();
  if (!viewer) redirect("/login?next=/confessions");
  // Read here so the strip's counts and the composer's state are right
  // in the first paint. The list itself loads in the client, like the
  // gratitude wall, because it is filtered, searched and paged there.
  const [categories, blocked, requireApproval] = await Promise.all([
    listCategoryTiles("confession"),
    confessionsBlocked(viewer.id),
    getSetting<boolean>(REQUIRE_APPROVAL_KEY, false),
  ]);
  return (
    <ConfessionsClient
      viewer={viewer}
      categories={categories.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        emoji: c.emoji,
        count: c.count,
      }))}
      wall={{ canPost: !blocked, requireApproval: requireApproval === true }}
    />
  );
}
