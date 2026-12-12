import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { guardAdminPage } from "@/lib/admin-auth";
import { getRole } from "@/lib/admin-roles";
import { RoleEditor } from "../role-editor";

export const metadata: Metadata = { title: "Role" };
export const dynamic = "force-dynamic";

export default async function RolePage({ params }: { params: Promise<{ id: string }> }) {
  await guardAdminPage();
  const { id } = await params;
  const role = await getRole(id);
  if (!role) notFound();
  return <RoleEditor initial={role.item} members={role.members} />;
}
