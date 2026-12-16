import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { listGroupCategories, listMyGroups } from "@/lib/groups";
import { GroupsClient } from "@/components/site/groups-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("page.groups.title", "Groups") };
}

export default async function GroupsPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const viewer = await getCurrentUser();
  if (!viewer) redirect("/login?next=/groups");
  const [categories, mine, sp] = await Promise.all([listGroupCategories(), listMyGroups(viewer.id), searchParams]);
  return <GroupsClient viewer={viewer} categories={categories} mine={mine} initialCategory={sp.category ?? ""} />;
}
