import type { Metadata } from "next";
import { GeographyClient } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Geography" };

export default async function GeographyPage() {
  await guardAdminPage();
  return <GeographyClient />;
}
