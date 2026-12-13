import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { SensitivePrefsClient } from "@/components/site/sensitive-prefs-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("sensitiveprefs.pageTitle", "Sensitive content"),
  };
}
export const dynamic = "force-dynamic";

export default async function SensitiveContentSettingsPage() {
  const viewer = await getCurrentUser();
  if (!viewer) redirect("/login?next=/settings/sensitive-content");
  return <SensitivePrefsClient viewer={viewer} />;
}
