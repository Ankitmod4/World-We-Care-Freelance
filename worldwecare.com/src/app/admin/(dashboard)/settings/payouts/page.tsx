import type { Metadata } from "next";
import { guardAdminPage } from "@/lib/admin-auth";
import { can } from "@/lib/admin-permissions";
import { SettingsShell } from "@/components/admin/settings-shell";
import { PayoutSettingsPanel } from "./panel";

export const metadata: Metadata = { title: "Payouts" };
export const dynamic = "force-dynamic";

export default async function PayoutSettingsPage() {
  const admin = await guardAdminPage();
  return (
    <SettingsShell
      title="Payouts"
      subtitle="What WorldWeCare keeps, how long money is held, and how members can be paid."
    >
      <PayoutSettingsPanel canEdit={can(admin, "finance.credentials")} />
    </SettingsShell>
  );
}
