import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { listGroupCategories } from "@/lib/groups";
import { listActiveCountries } from "@/lib/geography";
import { GroupNewClient } from "@/components/site/group-new-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("page.groups.new.title", "Start a group") };
}

export default async function NewGroupPage() {
  const viewer = await getCurrentUser();
  if (!viewer) redirect("/login?next=/groups/new");
  const [categories, countries] = await Promise.all([listGroupCategories(), listActiveCountries()]);
  return <GroupNewClient viewer={viewer} categories={categories} countries={countries} />;
}
