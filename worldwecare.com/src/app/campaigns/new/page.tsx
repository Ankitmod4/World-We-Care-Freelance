import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { editFromUrl } from "@/lib/submissions";
import { listPublicCategories } from "@/lib/campaign-categories";
import { CampaignNewClient } from "@/components/site/campaign-new-client";
import { getT } from "@/lib/i18n";
import { prisma } from "@/lib/db";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("page.campaigns.new.title", "Start a campaign"),
  };
}

export default async function NewCampaignPage({ searchParams }: { searchParams: Promise<{ edit?: string; group?: string }> }) {
  const viewer = await getCurrentUser();
  const sp = await searchParams;
  if (!viewer) redirect(`/login?next=${encodeURIComponent(sp.group ? `/campaigns/new?group=${sp.group}` : "/campaigns/new")}`);
  // Read here rather than in the client component: the category is a
  // required field, and options that arrive after the form does can
  // be scrolled past before they exist.
  const categories = await listPublicCategories();
  const edit = await editFromUrl("campaign", searchParams, viewer.id);
  // `?group=<slug>` from a group's "Start a mission": only for a member of a live group.
  const group =
    !edit && typeof sp.group === "string" && sp.group
      ? await prisma.group.findFirst({
          where: { slug: sp.group.slice(0, 200), status: "APPROVED", members: { some: { userId: viewer.id } } },
          select: { slug: true, name: true },
        })
      : null;
  return <CampaignNewClient viewer={viewer} categories={categories} edit={edit} group={group} />;
}
