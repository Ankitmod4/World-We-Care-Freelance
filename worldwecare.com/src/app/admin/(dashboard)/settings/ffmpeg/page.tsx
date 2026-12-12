import type { Metadata } from "next";
import { guardAdminPage } from "@/lib/admin-auth";
import { can } from "@/lib/admin-permissions";
import { SettingsShell } from "@/components/admin/settings-shell";
import { FfmpegPanel } from "./panel";

export const metadata: Metadata = { title: "Media / ffmpeg" };
export const dynamic = "force-dynamic";

export default async function FfmpegSettingsPage() {
  const admin = await guardAdminPage();
  return (
    <SettingsShell
      title="Media / ffmpeg"
      subtitle="Whether this server can turn an uploaded video into something every browser can play."
    >
      <FfmpegPanel canInstall={can(admin, "system.ffmpeg")} />
    </SettingsShell>
  );
}
