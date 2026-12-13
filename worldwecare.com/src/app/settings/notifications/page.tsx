import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { NotificationPrefsClient } from "@/components/site/notification-prefs-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("notifprefs.pageTitle", "Notification settings"),
  };
}
export const dynamic = "force-dynamic";

export default async function NotificationSettingsPage() {
  const viewer = await getCurrentUser();
  if (!viewer) redirect("/login?next=/settings/notifications");
  return <NotificationPrefsClient viewer={viewer} />;
}
