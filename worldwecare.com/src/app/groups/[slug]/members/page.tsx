import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { getGroupBySlug, listGroupMembers } from "@/lib/groups";
import { GroupMembersClient } from "@/components/site/group-members-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("page.groupMembers.title", "Group members") };
}

export default async function GroupMembersPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const viewer = await getCurrentUser();
  if (!viewer) redirect(`/login?next=/groups/${slug}/members`);
  const [group, list] = await Promise.all([getGroupBySlug(slug, viewer.id), listGroupMembers(slug, viewer.id)]);
  if (!group || !list) notFound();
  return <GroupMembersClient viewer={viewer} group={{ slug: group.slug, name: group.name }} initial={list} />;
}
