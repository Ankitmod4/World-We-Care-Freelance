import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { canOpenPage } from "@/lib/admin-permissions";
import { SETTINGS_TABS } from "@/components/admin/nav-config";

/**
 * /admin/settings has no page of its own — it's a sub-tree. Bounce to
 * the first tab this admin's roles open (a Live Streaming Moderator
 * lands on Live streaming, a Finance Admin on Stripe), or back to the
 * dashboard if none.
 */
export default async function SettingsIndex() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  const first = SETTINGS_TABS.find((t) => canOpenPage(admin, t.href));
  redirect(first ? first.href : "/admin?denied=1");
}
