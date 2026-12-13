import type { Metadata } from "next";
import { guardAdminPage } from "@/lib/admin-auth";
import { AnnouncementsClient } from "./client";

export const metadata: Metadata = { title: "Announcements" };
export const dynamic = "force-dynamic";

/**
 * /admin/announcements — send a message from the team to a group of
 * members, and see what was sent before. Needs members.announce (the
 * page rule in src/lib/admin-permissions.ts).
 */
export default async function AnnouncementsPage() {
  await guardAdminPage();
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <AnnouncementsClient />
    </div>
  );
}
