import type { Metadata } from "next";
import { PlacesClient } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Places" };
export const dynamic = "force-dynamic";

export default async function AdminPlacesPage() {
  await guardAdminPage();
  return <PlacesClient />;
}
