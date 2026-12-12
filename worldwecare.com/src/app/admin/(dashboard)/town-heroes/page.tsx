import type { Metadata } from "next";
import { TownHeroesAdminClient } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Town Heroes" };

export default async function TownHeroesAdminPage() {
  await guardAdminPage();
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <TownHeroesAdminClient />
    </div>
  );
}
