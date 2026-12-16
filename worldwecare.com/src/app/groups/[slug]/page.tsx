import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { getGroupBySlug } from "@/lib/groups";
import { GroupDetailClient } from "@/components/site/group-detail-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  // No viewer: a link preview must only ever show an approved group.
  const g = await getGroupBySlug(slug);
  const t = await getT();
  return {
    title: g ? g.name : t("page.group.title", "Group"),
    description: g?.tagline ?? undefined,
    openGraph: g ? { title: g.name, description: g.tagline ?? undefined, images: g.coverUrl ? [g.coverUrl] : undefined } : undefined,
  };
}

export default async function GroupPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ post?: string }>;
}) {
  const { slug } = await params;
  const viewer = await getCurrentUser();
  if (!viewer) redirect(`/login?next=/groups/${slug}`);
  const group = await getGroupBySlug(slug, viewer.id);
  if (!group) notFound();
  const { post } = await searchParams;
  return <GroupDetailClient viewer={viewer} initial={group} postPetition={typeof post === "string" ? post : null} />;
}
