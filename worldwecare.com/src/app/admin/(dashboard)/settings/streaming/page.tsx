import type { Metadata } from "next";
import { guardAdminPage } from "@/lib/admin-auth";
import { can } from "@/lib/admin-permissions";
import { SettingsShell } from "@/components/admin/settings-shell";
import { StreamingPanel } from "./panel";

export const metadata: Metadata = { title: "Live streaming" };
export const dynamic = "force-dynamic";

export default async function StreamingSettingsPage() {
  const admin = await guardAdminPage();
  return (
    <SettingsShell
      title="Live streaming"
      subtitle="The MediaMTX server that carries one-to-one sessions, and whether this app can reach it."
    >
      <StreamingPanel canEdit={can(admin, "live.settings")} />
    </SettingsShell>
  );
}
