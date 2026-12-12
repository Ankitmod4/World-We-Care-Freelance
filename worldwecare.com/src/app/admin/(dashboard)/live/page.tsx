import type { Metadata } from "next";
import { LiveAdmin } from "./client";
import { guardAdminPage } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Live" };
export const dynamic = "force-dynamic";

export default async function AdminLivePage() {
  await guardAdminPage();
  return <LiveAdmin />;
}
