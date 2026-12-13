import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { listChildren } from "@/lib/families";
import { EduFrame } from "@/components/site/edu-frame";
import { EduFamilyClient } from "@/components/site/edu-family-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("edu.family.pageTitle", "My children") };
}
export const dynamic = "force-dynamic";

/**
 * A parent's children: the profiles they enrol in courses. Accounts
 * are 18+, so children learn through their parent. Signed in only.
 */
export default async function FamilyPage() {
  const viewer = await getCurrentUser();
  if (!viewer) redirect(`/login?next=${encodeURIComponent("/education/family")}`);
  const children = await listChildren(viewer.id);
  return (
    <EduFrame viewer={viewer}>
      <EduFamilyClient initial={children} year={new Date().getUTCFullYear()} />
    </EduFrame>
  );
}
